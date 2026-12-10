"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  calcBookingFees,
  isSlotReleasingStatus,
  isValidDateString,
  isPastDate,
  isValidTimeRange,
  normalizeTimeInput,
} from "@/lib/booking-shared";
import { ensureDummyFullPayment } from "@/lib/payment/service";
import { releaseBookingSlot } from "@/lib/booking";
import { notifyBookingCreated } from "@/lib/notifications";
import { recordPromotionEvent } from "@/lib/promotion";

export type BookingFormState = {
  ok: boolean;
  message?: string;
  redirectTo?: string;
};

export async function createBooking(
  _prev: BookingFormState | null,
  formData: FormData
): Promise<BookingFormState> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "Silakan login terlebih dahulu." };
  }

  // Booking dibuat atas nama pemesan (cosplayer_id = user.id). Akun kameko/admin
  // tidak boleh memakai alur ini: itu menghasilkan booking yang tidak bisa
  // diproses (kameko menjadi pemesan sekaligus fotografer).
  const { data: viewerProfile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if (viewerProfile?.role !== "cosplayer") {
    return {
      ok: false,
      message: "Booking hanya dapat dilakukan oleh akun cosplayer.",
    };
  }

  const kamekoId = String(formData.get("kamekoId") ?? "");
  const packageId = String(formData.get("packageId") ?? "");
  const slotDate = String(formData.get("slotDate") ?? "");
  // Jam mentah dari form divalidasi dulu; normalisasi baru setelah itu supaya
  // input rusak seperti "99:99" ditolak, bukan diam-diam jadi null.
  const startTimeRaw = String(formData.get("startTime") ?? "").trim();
  const endTimeRaw = String(formData.get("endTime") ?? "").trim();
  const brief = String(formData.get("brief") ?? "").trim() || null;
  if (brief && brief.length > 1000) {
    return {
      ok: false,
      message: "Catatan awal maksimal 1.000 karakter.",
    };
  }
  // Dummy sementara: semua metode diarahkan ke transfer bank (nomor rekening).
  // Nanti diganti integrasi payment gateway.
  const paymentMethod = String(formData.get("paymentMethod") ?? "bank_transfer");
  const dbReady = String(formData.get("dbReady") ?? "") === "1";
  const source = String(formData.get("source") ?? "");

  if (!kamekoId || !packageId || !slotDate) {
    return { ok: false, message: "Data booking belum lengkap." };
  }

  if (!dbReady) {
    return {
      ok: false,
      message:
        "Booking belum bisa diproses karena data paket/fotografer belum tersinkron ke database. Coba refresh halaman.",
    };
  }

  // Kolom FK bertipe uuid; tolak lebih awal agar pesan errornya jelas
  // (bukan "invalid input syntax for type uuid" dari Postgres).
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!UUID_RE.test(kamekoId) || !UUID_RE.test(packageId)) {
    return {
      ok: false,
      message:
        "Data fotografer atau paket tidak valid. Muat ulang halaman profil fotografer lalu coba lagi.",
    };
  }

  // Validasi tanggal & jam di server (atribut min pada input hanya klien).
  if (!isValidDateString(slotDate)) {
    return { ok: false, message: "Format tanggal tidak valid." };
  }
  if (isPastDate(slotDate)) {
    return { ok: false, message: "Tanggal booking tidak boleh di masa lalu." };
  }

  // Jam: kosong = fleksibel (boleh). Terisi tapi tidak valid = tolak.
  // normalizeTimeInput mengembalikan null untuk input rusak seperti "99:99",
  // jadi null hanya boleh diterima kalau input memang kosong.
  const startTime = normalizeTimeInput(startTimeRaw);
  const endTime = normalizeTimeInput(endTimeRaw);

  if (startTimeRaw && !startTime) {
    return { ok: false, message: "Format jam mulai tidak valid (gunakan HH:MM)." };
  }
  if (endTimeRaw && !endTime) {
    return { ok: false, message: "Format jam selesai tidak valid (gunakan HH:MM)." };
  }

  const timeCheck = isValidTimeRange(startTime, endTime);
  if (!timeCheck.ok) {
    return { ok: false, message: timeCheck.reason ?? "Jam booking tidak valid." };
  }

  // ------------------------------------------------------------------
  // Harga TIDAK PERNAH dari browser. Ambil paket aktif dari DB dan pakai
  // harga di sana. KamekoId pada booking juga dipastikan konsisten.
  // ------------------------------------------------------------------
  const priceClient = createAdminClient();
  const { data: pkg, error: pkgError } = await priceClient
    .from("packages")
    .select("id, price, is_active")
    .eq("id", packageId)
    .maybeSingle();

  if (pkgError) {
    console.error("[booking] gagal membaca paket:", pkgError);
    return { ok: false, message: "Gagal memuat data paket. Coba lagi." };
  }
  if (!pkg || pkg.is_active === false) {
    return { ok: false, message: "Paket tidak ditemukan atau sudah tidak aktif." };
  }
  const packagePrice = Number(pkg.price ?? 0);
  if (!Number.isFinite(packagePrice) || packagePrice <= 0) {
    return { ok: false, message: "Harga paket belum diatur. Hubungi admin." };
  }
  const totalAmount = packagePrice;

  // Fotografer harus ada dan aktif; paket berlaku platform-wide sehingga cukup
  // memastikan kamekoId valid (bukan milik paket).
  const { data: kameko } = await priceClient
    .from("profiles")
    .select("id, role")
    .eq("id", kamekoId)
    .maybeSingle();
  if (!kameko || kameko.role !== "kameko") {
    return { ok: false, message: "Fotografer tidak ditemukan. Muat ulang halaman lalu coba lagi." };
  }

  // ------------------------------------------------------------------
  // Lapis 1: validasi server double-booking (constraint 0021 = lapis 2).
  // Slot dianggap terisi bila ada booking NON-terminal lain di kameko +
  // tanggal + jam mulai yang sama. Booking fleksibel (tanpa jam) dilewati.
  // ------------------------------------------------------------------
  let availabilityId: string | null = null;
  const availabilityIdRaw = String(formData.get("availabilityId") ?? "");
  if (startTime) {
    const { data: activeSameSlot } = await supabase
      .from("bookings")
      .select("id")
      .eq("kameko_id", kamekoId)
      .eq("slot_date", slotDate)
      .eq("start_time", startTime)
      .not("status", "in", `(${["dibatalkan", "direfund", "dikembalikan", "batal"].join(",")})`)
      .limit(1);
    if (activeSameSlot && activeSameSlot.length > 0) {
      return {
        ok: false,
        message: "Slot jadwal sudah dibooking. Pilih jadwal lain.",
      };
    }

    // Resolve slot availability yang cocok. Kalau kameko belum mendaftarkan
    // slot di jadwalnya, booking tetap boleh (fleksibel) tanpa availability_id.
    const admin = createAdminClient();
    const { data: slot } = await admin
      .from("availability")
      .select("id, is_booked")
      .eq("kameko_id", kamekoId)
      .eq("slot_date", slotDate)
      .eq("start_time", startTime)
      .maybeSingle();
    if (slot) {
      if (slot.is_booked) {
        return {
          ok: false,
          message: "Slot jadwal sudah dibooking. Pilih jadwal lain.",
        };
      }
      // Bila form mengirim availabilityId, harus cocok dengan slot yang
      // di-resolve server (jangan percaya id dari browser begitu saja).
      if (availabilityIdRaw && availabilityIdRaw !== slot.id) {
        return {
          ok: false,
          message: "Slot jadwal tidak cocok. Muat ulang halaman lalu pilih jadwal lagi.",
        };
      }
      availabilityId = String(slot.id);
    } else {
      console.warn(
        `[booking] slot ${slotDate} ${startTime} kameko ${kamekoId} tidak ada di availability; booking fleksibel tanpa availability_id`
      );
    }
  }

  const { serviceFee, kamekoPayout } = calcBookingFees(totalAmount);

  const { data: booking, error: bookingError } = await supabase
    .from("bookings")
    .insert({
      cosplayer_id: user.id,
      kameko_id: kamekoId,
      package_id: packageId,
      availability_id: availabilityId,
      slot_date: slotDate,
      start_time: startTime,
      end_time: endTime,
      brief,
      total_amount: totalAmount,
      service_fee: serviceFee,
      kameko_payout: kamekoPayout,
      status: "menunggu_konfirmasi",
      payment_status: "menunggu",
    })
    .select("id, total_amount")
    .single();

  if (bookingError || !booking) {
    // 23505 = unique violation (uq_bookings_active_slot, migrasi 0021) atau
    // trigger guard_double_booking: slot keburu dipesan orang lain (race).
    if (bookingError?.code === "23505") {
      return {
        ok: false,
        message: "Slot jadwal sudah dibooking. Pilih jadwal lain.",
      };
    }
    return {
      ok: false,
      message: bookingError?.message ?? "Gagal membuat booking.",
    };
  }

  // Tandai slot availability terisi. Best-effort: booking sudah tercatat dan
  // index 0021 tetap mencegah double-booking walau flag ini gagal ter-update.
  if (availabilityId) {
    try {
      const admin = createAdminClient();
      const { error: slotErr } = await admin
        .from("availability")
        .update({ is_booked: true })
        .eq("id", availabilityId)
        .eq("is_booked", false);
      if (slotErr) console.error("[booking] gagal menandai slot terisi:", slotErr);
    } catch (e) {
      console.error("[booking] gagal menandai slot terisi:", e);
    }
  }

  // Buat/ambil transaksi pembayaran dummy (transfer nomor rekening) agar user
  // bisa langsung checkout. Disimpan via service role agar pembuatan ref robust.
  // Pakai nominal hasil DB, bukan nilai form: trigger guard_booking_insert_pricing
  // menghitung ulang harga dari packages.price sehingga nilai form bisa berbeda.
  try {
    await ensureDummyFullPayment(booking.id, Number(booking.total_amount));
  } catch (e) {
    // Booking sudah tercatat; arahkan ke checkout/detail agar bisa dicoba lagi.
    console.error("Gagal menyiapkan pembayaran dummy:", e);
  }

  const params = new URLSearchParams({
    bookingId: booking.id,
    metode: paymentMethod || "bank_transfer",
  });

  // Atribusi promosi: booking yang dimulai dari slot berlabel.
  // Dicatat apa adanya — kalau kameko tidak sedang dipromosikan, baris ini
  // tetap berguna sebagai baseline pembanding.
  void recordPromotionEvent(kamekoId, "booking_started", {
    bookingId: booking.id,
    placement: source === "promoted" ? "discovery" : "organic",
  });

  // Fire-and-forget notification
  notifyBookingCreated(booking.id);

  redirect(`/booking/${booking.id}/bayar?${params.toString()}`);
}

export type BookingCancelState = {
  ok: boolean;
  message?: string;
};

/**
 * Batalkan booking (pemesan atau kameko pemilik) selama belum dibayar.
 * Status jadi 'dibatalkan' (terminal) dan slot availability dibebaskan.
 * Setelah dibayar, pembatalan harus lewat jalur refund (payment-actions).
 */
export async function cancelBooking(
  _prev: BookingCancelState | null,
  formData: FormData
): Promise<BookingCancelState> {
  const bookingId = String(formData.get("bookingId") ?? "");
  if (!bookingId) return { ok: false, message: "ID booking tidak valid." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Silakan login terlebih dahulu." };

  const { data: booking } = await supabase
    .from("bookings")
    .select("id, cosplayer_id, kameko_id, status, payment_status, availability_id")
    .eq("id", bookingId)
    .maybeSingle();
  if (!booking) return { ok: false, message: "Booking tidak ditemukan." };
  if (booking.cosplayer_id !== user.id && booking.kameko_id !== user.id) {
    return { ok: false, message: "Akses ditolak." };
  }
  if (isSlotReleasingStatus(String(booking.status)) || booking.status === "selesai") {
    return { ok: false, message: "Booking ini sudah tidak aktif." };
  }
  if (booking.payment_status === "dibayar") {
    return {
      ok: false,
      message: "Booking yang sudah dibayar tidak bisa dibatalkan langsung. Ajukan refund.",
    };
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from("bookings")
    .update({ status: "dibatalkan" })
    .eq("id", bookingId)
    .in("status", ["menunggu_konfirmasi", "dikonfirmasi"]);
  if (error) {
    console.error("[booking] gagal membatalkan:", error);
    return { ok: false, message: "Booking belum dapat dibatalkan. Coba lagi." };
  }

  await releaseBookingSlot(bookingId, booking.availability_id);
  revalidatePath(`/booking/${bookingId}`);
  revalidatePath("/transaksi");
  return { ok: true, message: "Booking dibatalkan. Slot jadwal dibebaskan." };
}
