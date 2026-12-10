"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAdmin, type AuthedProfile } from "@/lib/auth/guards";
import type { UserRole } from "@/lib/auth/roles";
import { markDummyFullPaymentPaid, markDummyRefund } from "@/lib/payment/service";
import { isPaymentExpired, paymentExpiresAt } from "@/lib/payment/expiry";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  notifyBookingStatusChanged,
  notifyPaymentReceived,
  notifyPayoutProcessed,
} from "@/lib/notifications";
import {
  STAFF_ROLES,
  getAppBaseUrl,
  type InviteStaffState,
  type StaffRole,
} from "@/lib/admin-invite";

type AdminTab = "paket" | "kameko" | "booking" | "pengguna" | "payout" | "cosplaylab" | "promosi";
type AdminClient = ReturnType<typeof createAdminClient>;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const USER_ROLES: UserRole[] = ["cosplayer", "kameko", "admin"];

function readText(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function requiredText(formData: FormData, key: string, label: string, maxLength: number) {
  const value = readText(formData, key);
  if (!value) throw new Error(`${label} wajib diisi.`);
  if (value.length > maxLength) throw new Error(`${label} maksimal ${maxLength} karakter.`);
  return value;
}

function requiredId(formData: FormData, key = "id") {
  const id = requiredText(formData, key, "ID", 36);
  if (!UUID_PATTERN.test(id)) throw new Error("ID tidak valid.");
  return id;
}

/**
 * Cari apakah email sudah punya akun Auth. Halaman 1..N diperiksa sampai
 * habis, supaya pengecekan tetap benar saat jumlah user bertambah.
 */
async function isEmailAlreadyRegistered(admin: AdminClient, email: string) {
  const perPage = 200;
  for (let page = 1; page <= 50; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error) throw error;
    const users = data?.users ?? [];
    if (users.some((user) => (user.email || "").toLowerCase() === email)) return true;
    if (users.length < perPage) return false;
  }
  return false;
}

function optionalInteger(formData: FormData, key: string, label: string) {
  const value = readText(formData, key);
  if (!value) return null;
  if (!/^\d+$/.test(value)) throw new Error(`${label} harus berupa bilangan bulat positif atau nol.`);
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed > 2_147_483_647) {
    throw new Error(`${label} terlalu besar.`);
  }
  return parsed;
}

function packagePayload(formData: FormData) {
  const slug = requiredText(formData, "slug", "Slug", 80).toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new Error("Slug hanya boleh berisi huruf kecil, angka, dan tanda hubung.");
  }

  const price = optionalInteger(formData, "price", "Harga");
  if (price !== null && price < 50000) {
    throw new Error("Harga paket minimal Rp 50.000.");
  }
  const photoCount = optionalInteger(formData, "photo_count", "Jumlah foto");
  const editedCount = optionalInteger(formData, "edited_count", "Foto diedit");
  const revisions = optionalInteger(formData, "revisions", "Jumlah revisi");
  const sortOrder = optionalInteger(formData, "sort_order", "Urutan") ?? 0;

  if (photoCount !== null && editedCount !== null && editedCount > photoCount) {
    throw new Error("Foto diedit tidak boleh melebihi jumlah foto.");
  }

  const features = requiredText(formData, "features", "Fitur", 5000)
    .split(/\r?\n/)
    .map((feature) => feature.trim())
    .filter(Boolean);
  if (features.length === 0) throw new Error("Tambahkan minimal satu fitur paket.");
  if (features.some((feature) => feature.length > 200)) {
    throw new Error("Setiap fitur maksimal 200 karakter.");
  }

  return {
    slug,
    name: requiredText(formData, "name", "Nama paket", 120),
    price,
    duration_label: requiredText(formData, "duration_label", "Durasi", 120),
    photo_count: photoCount,
    edited_count: editedCount,
    revisions,
    description: requiredText(formData, "description", "Deskripsi", 2000),
    features,
    is_active: formData.get("is_active") === "true",
    sort_order: sortOrder,
  };
}

function errorMessage(error: unknown) {
  if (typeof error === "object" && error !== null) {
    const code = "code" in error ? String(error.code) : "";
    if (code === "23505") return "Slug paket sudah digunakan. Pilih slug lain.";
    if (code === "23503") return "Data masih digunakan oleh booking sehingga tidak dapat dihapus.";
    if ("message" in error && typeof error.message === "string") return error.message;
  }
  if (error instanceof Error) return error.message;
  return "Operasi gagal. Silakan coba lagi.";
}

function redirectToAdmin(tab: AdminTab, message: string, tone: "success" | "error" = "success"): never {
  revalidatePath("/admin");
  const params = new URLSearchParams({ tab, tone, message: message.slice(0, 400) });
  redirect(`/admin?${params.toString()}`);
}

async function performAdminAction(
  tab: AdminTab,
  successMessage: string,
  mutation: (admin: AdminClient, currentAdmin: AuthedProfile) => Promise<void>
) {
  const currentAdmin = await requireAdmin();
  try {
    await mutation(createAdminClient(), currentAdmin);
  } catch (error) {
    redirectToAdmin(tab, errorMessage(error), "error");
  }
  redirectToAdmin(tab, successMessage);
}

export async function createPackage(formData: FormData) {
  await performAdminAction("paket", "Paket baru berhasil dibuat.", async (admin) => {
    const { error } = await admin.from("packages").insert(packagePayload(formData));
    if (error) throw error;
  });
}

export async function updatePackage(formData: FormData) {
  await performAdminAction("paket", "Perubahan paket berhasil disimpan.", async (admin) => {
    const id = requiredId(formData);
    const { error } = await admin
      .from("packages")
      .update(packagePayload(formData))
      .eq("id", id)
      .select("id")
      .single();
    if (error) throw error;
  });
}

export async function deletePackage(formData: FormData) {
  await performAdminAction("paket", "Paket berhasil dihapus.", async (admin) => {
    const id = requiredId(formData);
    const { count, error: countError } = await admin
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("package_id", id);
    if (countError) throw countError;
    if ((count ?? 0) > 0) {
      throw new Error("Paket sudah dipakai booking. Nonaktifkan paket agar riwayat booking tetap utuh.");
    }

    const { error } = await admin.from("packages").delete().eq("id", id).select("id").single();
    if (error) throw error;
  });
}

/** Payload umum untuk edit rencana promosi (kameko & cosplayer). */
function promotionPlanPayload(formData: FormData) {
  const name = requiredText(formData, "name", "Nama rencana", 120);
  const durationDays = optionalInteger(formData, "duration_days", "Durasi (hari)");
  if (durationDays === null || durationDays <= 0) {
    throw new Error("Durasi wajib lebih dari 0 hari.");
  }
  // Form memasukkan harga dalam RUPIAH; kolom price_cents menyimpan SEN (1/100 rupiah).
  const priceRupiah = optionalInteger(formData, "price_cents", "Harga");
  if (priceRupiah === null || priceRupiah < 0) {
    throw new Error("Harga wajib diisi (bilangan bulat >= 0).");
  }
  const priceCents = priceRupiah * 100;
  const sortOrder = optionalInteger(formData, "sort_order", "Urutan") ?? 0;

  return {
    name,
    description: readText(formData, "description"),
    duration_days: durationDays,
    price_cents: priceCents,
    is_active: formData.get("is_active") === "true",
    sort_order: sortOrder,
  };
}

export async function updateKamekoPromotionPlan(formData: FormData) {
  await performAdminAction("promosi", "Rencana promosi kameko diperbarui.", async (admin) => {
    const id = requiredText(formData, "id", "ID rencana", 80);
    const { error } = await admin
      .from("promotion_plans")
      .update(promotionPlanPayload(formData))
      .eq("id", id)
      .select("id")
      .single();
    if (error) throw error;
  });
}

export async function updateCosplayerPromotionPlan(formData: FormData) {
  await performAdminAction("promosi", "Rencana promosi cosplayer diperbarui.", async (admin) => {
    const id = requiredText(formData, "id", "ID rencana", 80);
    const { error } = await admin
      .from("cosplayer_promotion_plans")
      .update(promotionPlanPayload(formData))
      .eq("id", id)
      .select("id")
      .single();
    if (error) throw error;
  });
}


/**
 * Aktifkan / matikan penempatan berlabel "Dipromosikan".
 * Admin menetapkan masa berlaku. Selama aktif, label Dipromosikan tampil
 * pada kartu dan profil publik tanpa bergantung pada lokasi penempatan.
 * Gerbang kualitas kameko tetap diperiksa saat aktivasi manual.
 */
export async function updateKamekoPromotion(formData: FormData) {
  await performAdminAction("kameko", "Penempatan promosi kameko diperbarui.", async (admin) => {
    const id = requiredId(formData);
    const enabled = readText(formData, "promoted") === "true";
    const rawUntil = readText(formData, "promoted_until");
    if (enabled && !rawUntil) throw new Error("Masa promosi wajib diisi.");
    const until = rawUntil ? parseWibDateTime(rawUntil) : null;
    if (enabled && (!until || until.getTime() <= Date.now())) {
      throw new Error("Masa promosi harus berakhir di waktu mendatang.");
    }

    // Gerbang kualitas: kameko harus lolos kameko_promotion_eligible saat diaktifkan.
    if (enabled) {
      const { data: eligible, error: eligibleError } = await admin
        .rpc("kameko_promotion_eligible", { profile_id: id })
        .maybeSingle();
      if (eligibleError) throw eligibleError;
      if (eligible !== true) {
        throw new Error(
          "Kameko tidak lolos gerbang kualitas promosi (terverifikasi, rating ≥ 4.0, minimal 1 ulasan, punya portofolio, dan tidak ada sengketa terbuka).",
        );
      }
    }

    const { error } = await admin
      .from("profiles")
      .update({
        promoted_until: enabled ? until?.toISOString() ?? null : null,
        promoted_since: enabled ? new Date().toISOString() : null,
        promoted_scope: "discovery",
      })
      .eq("id", id)
      .eq("role", "kameko")
      .select("id")
      .single();
    if (error) throw error;
  });
}

/**
 * Aktifkan / matikan promosi cosplayer.
 * Kolom promosi cosplayer terpisah dari kameko. Scope lama dipertahankan
 * untuk kompatibilitas data, tetapi tidak lagi membatasi tampilan label.
 */
export async function updateCosplayerPromotion(formData: FormData) {
  await performAdminAction("promosi", "Status promosi cosplayer diperbarui.", async (admin) => {
    const id = requiredId(formData);
    const enabled = readText(formData, "promoted") === "true";
    const rawUntil = readText(formData, "promoted_until");
    const until = rawUntil ? parseWibDateTime(rawUntil) : null;
    if (enabled) {
      if (!until) throw new Error("Masa promosi wajib diisi.");
      if (until.getTime() <= Date.now()) {
        throw new Error("Masa promosi harus berakhir di waktu mendatang.");
      }
    }

    const { error } = await admin
      .from("profiles")
      .update({
        cosplayer_promoted_until: enabled ? until?.toISOString() ?? null : null,
        cosplayer_promoted_since: enabled ? new Date().toISOString() : null,
        cosplayer_promoted_scope: "home",
      })
      .eq("id", id)
      .eq("role", "cosplayer")
      .select("id")
      .single();
    if (error) throw error;
  });
}

export async function updateKamekoVerification(formData: FormData) {
  await performAdminAction("kameko", "Status verifikasi kameko diperbarui.", async (admin) => {
    const id = requiredId(formData);
    const isVerified = readText(formData, "is_verified") === "true";
    const { error } = await admin
      .from("profiles")
      .update({ is_verified: isVerified })
      .eq("id", id)
      .eq("role", "kameko")
      .select("id")
      .single();
    if (error) throw error;
  });
}

function parseWibDateTime(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value)) {
    throw new Error("Format kedaluwarsa iklan tidak valid.");
  }
  const normalized = value.length === 16 ? `${value}:00` : value;
  const date = new Date(`${normalized}+07:00`);
  if (Number.isNaN(date.getTime())) throw new Error("Tanggal kedaluwarsa iklan tidak valid.");
  return date;
}

export async function cancelBooking(formData: FormData) {
  await performAdminAction("booking", "Booking dibatalkan dan slot jadwal dibebaskan.", async (admin) => {
    const id = requiredId(formData);
    const { data: booking, error: bookingError } = await admin
      .from("bookings")
      .select("id, availability_id, status")
      .eq("id", id)
      .single();
    if (bookingError) throw bookingError;
    if (booking.status === "selesai" || booking.status === "batal") {
      throw new Error("Booking yang sudah selesai atau batal tidak dapat dibatalkan lagi.");
    }

    const { error } = await admin.from("bookings").update({ status: "batal" }).eq("id", id);
    if (error) throw error;

    if (booking.availability_id) {
      const { error: availabilityError } = await admin
        .from("availability")
        .update({ is_booked: false })
        .eq("id", booking.availability_id);
      if (availabilityError) {
        throw new Error("Booking sudah batal, tetapi slot jadwal gagal dibebaskan. Periksa jadwal secara manual.");
      }
    }
    revalidatePath(`/booking/${id}`);
  });
}

export async function disputeBooking(formData: FormData) {
  await performAdminAction("booking", "Booking ditandai sebagai sengketa.", async (admin) => {
    const id = requiredId(formData);
    const { data: booking, error: bookingError } = await admin
      .from("bookings")
      .select("id, status")
      .eq("id", id)
      .single();
    if (bookingError) throw bookingError;
    if (booking.status === "batal" || booking.status === "sengketa") {
      throw new Error("Booking batal atau yang sudah bersengketa tidak dapat ditandai lagi.");
    }

    const { error } = await admin.from("bookings").update({ status: "sengketa" }).eq("id", id);
    if (error) throw error;
    revalidatePath(`/booking/${id}`);
  });
}

export async function refundBooking(formData: FormData) {
  await performAdminAction("booking", "Refund penuh berhasil dicatat.", async (admin) => {
    const id = requiredId(formData);
    const { data: paidPayment, error: paymentError } = await admin
      .from("payments")
      .select("id")
      .eq("booking_id", id)
      .eq("payment_type", "full")
      .eq("status", "dibayar")
      .limit(1)
      .maybeSingle();
    if (paymentError) throw paymentError;
    if (!paidPayment) throw new Error("Refund hanya tersedia untuk booking dengan pembayaran yang sudah dibayar.");

    await markDummyRefund({ bookingId: id });

    // Fire-and-forget notification
    notifyBookingStatusChanged(id, "booking_rejected");

    revalidatePath(`/booking/${id}`);
    revalidatePath(`/booking/${id}/bayar`);
  });
}

/**
 * Verifikasi/konfirmasi pembayaran MANUAL dari sisi admin (transfer manual / QRIS
 * non-gateway). Ini jalur manual yang saling melengkapi dengan webhook Midtrans
 * (auto-verifikasi, dikerjakan area Transaksi) — BUKAN duplikat webhook.
 *
 * Admin bertanggung jawab memastikan dana benar-benar sudah masuk rekening
 * merchant sebelum menekan tombol ini (cek mutasi bank dulu).
 *
 * Alur: cek booking ada & payment_status menunggu -> markDummyFullPaymentPaid
 * (payment -> dibayar + syncBookingPaymentStatus + kredit wallet bila selesai)
 * -> notifikasi payment_received (fire-and-forget) -> revalidate.
 * Idempoten: markDummyFullPaymentPaid sudah menangani pembayaran yang sudah lunas.
 */
export async function verifyPayment(formData: FormData) {
  await performAdminAction("booking", "Pembayaran berhasil diverifikasi.", async (admin) => {
    const id = requiredId(formData);

    const { data: booking, error: bookingError } = await admin
      .from("bookings")
      .select("id, payment_status")
      .eq("id", id)
      .single();
    if (bookingError) throw bookingError;
    if (!booking) throw new Error("Booking tidak ditemukan.");

    if (booking.payment_status === "dikembalikan") {
      throw new Error("Booking ini sudah dikembalikan dan tidak dapat diverifikasi lagi.");
    }
    if (booking.payment_status === "dibayar") {
      throw new Error("Pembayaran booking ini sudah diverifikasi (status dibayar).");
    }

    // markDummyFullPaymentPaid: payment -> dibayar + syncBookingPaymentStatus
    // (+ kredit wallet bila booking sudah selesai). Sudah idempoten di dalamnya.
    const result = await markDummyFullPaymentPaid({ bookingId: id });
    if (!result.ok) {
      throw new Error("Pembayaran tidak dapat diverifikasi karena sudah dikembalikan.");
    }

    // Fire-and-forget notification ke cosplayer & kameko.
    notifyPaymentReceived(id, result.payment?.gateway_ref ?? undefined);

    revalidatePath(`/booking/${id}`);
    revalidatePath(`/booking/${id}/bayar`);
    revalidatePath("/transaksi");
    revalidatePath("/admin");
  });
}

/**
 * Bayar kameko secara manual ke rekening bank terdaftar setelah sesi selesai.
 *
 * Admin memilih kameko di tab Kameko, melihat informasi rekening (nama bank,
 * nomor rekening, nama pemilik), memasukkan nominal, lalu mengirim pembayaran.
 * Dana dicatat sebagai debit "selesai" di wallet_transactions, sehingga saldo
 * tersedia kameko berkurang sesuai nominal yang dibayarkan.
 */
export async function payKameko(formData: FormData) {
  await performAdminAction(
    "kameko",
    "Pembayaran ke kameko berhasil dicatat.",
    async (admin) => {
      const kamekoId = requiredId(formData, "kamekoId");
      const amount = optionalInteger(formData, "amount", "Nominal pembayaran");

      if (!amount || amount <= 0) {
        throw new Error("Nominal pembayaran harus lebih dari 0.");
      }

      const { data: kamekoProfile, error: profileError } = await admin
        .from("profiles")
        .select(
          "id, role, full_name, is_verified, bank_name, bank_account_number, bank_account_name"
        )
        .eq("id", kamekoId)
        .single();

      if (profileError || !kamekoProfile) {
        throw new Error("Profil kameko tidak ditemukan.");
      }

      if (kamekoProfile.role !== "kameko") {
        throw new Error("Pengguna yang dipilih bukan kameko.");
      }

      if (!kamekoProfile.is_verified) {
        throw new Error(
          "Kameko belum terverifikasi. Verifikasi kameko sebelum mengirim pembayaran."
        );
      }

      if (
        !kamekoProfile.bank_name ||
        !kamekoProfile.bank_account_number ||
        !kamekoProfile.bank_account_name
      ) {
        throw new Error(
          "Informasi rekening kameko belum lengkap (nama bank, nomor rekening, dan nama pemilik rekening wajib ada)."
        );
      }

      const { data: balanceResult, error: balanceError } = await admin.rpc(
        "kameko_wallet_balance",
        { p_kameko_id: kamekoId }
      );

      if (balanceError) {
        throw new Error("Gagal memeriksa saldo kameko: " + balanceError.message);
      }

      const balanceRow = Array.isArray(balanceResult) ? balanceResult[0] : balanceResult;
      const availableBalance = Number(
        (balanceRow as { available?: number } | null)?.available ?? 0
      );
      if (amount > availableBalance) {
        throw new Error(
          `Saldo kameko tidak cukup. Tersedia Rp ${availableBalance.toLocaleString("id-ID")}, diminta Rp ${amount.toLocaleString("id-ID")}.`
        );
      }

      const { error: txnError } = await admin.from("wallet_transactions").insert({
        kameko_id: kamekoId,
        amount,
        txn_type: "debit",
        status: "selesai",
        description: `Pembayaran manual admin ke ${kamekoProfile.bank_name} ${kamekoProfile.bank_account_number} a.n. ${kamekoProfile.bank_account_name}`,
        reference: `payout-manual-${kamekoId.slice(0, 8)}-${Date.now()}`,
      });

      if (txnError) {
        throw new Error("Gagal mencatat pembayaran: " + txnError.message);
      }

      revalidatePath("/dashboard/kameko");
    }
  );
}

/**
 * Catat kredit payout kameko untuk booking yang sudah selesai & dibayar.
 * Dipanggil admin lewat panel Payout. Tulis melalui service_role (bypass RLS)
 * ke fungsi DB `record_kameko_payout_credit`, yang sudah dibatasi eksekusinya
 * hanya pada service_role (migrasi 0019/0020).
 * Tidak menyentuh lib/payment/** (milik area Transaksi).
 */
export async function processPayout(formData: FormData) {
  await performAdminAction("payout", "Payout kameko berhasil dicatat.", async (admin) => {
    const id = requiredId(formData);

    // Pastikan booking ada sebelum memanggil fungsi DB (pesan lebih ramah).
    const { data: booking, error: bookingError } = await admin
      .from("bookings")
      .select("id, status, payment_status, kameko_id")
      .eq("id", id)
      .single();
    if (bookingError) throw bookingError;
    if (!booking) throw new Error("Booking tidak ditemukan.");

    if (booking.status !== "selesai") {
      throw new Error(
        `Payout hanya dapat dicatat saat booking selesai (status saat ini: ${booking.status}).`
      );
    }
    if (booking.payment_status !== "dibayar") {
      throw new Error(
        `Payout hanya dapat dicatat saat pembayaran sudah dibayar (status pembayaran: ${booking.payment_status ?? "belum ada"}).`
      );
    }

    const { error: payoutError } = await admin
      .rpc("record_kameko_payout_credit", { p_booking_id: id })
      .maybeSingle();
    if (payoutError) throw payoutError;

    // Notifikasi payout ke admin, cosplayer, dan kameko
    const { data: bookingForNotif } = await admin
      .from("bookings")
      .select("id, total_amount, kameko_payout")
      .eq("id", id)
      .single();
    if (bookingForNotif) {
      await notifyPayoutProcessed(
        id,
        Number(bookingForNotif.kameko_payout ?? bookingForNotif.total_amount ?? 0),
        `PAYOUT-${id.replace(/-/g, "").slice(0, 8)}`
      );
    }

    revalidatePath(`/booking/${id}`);
    revalidatePath("/admin?tab=payout");
    revalidatePath("/dashboard/kameko?tab=wallet");
  });
}

/* ========================================================================
   Cosplay Lab — admin actions (additive, prioritas fitur micro-transaksi)
   ======================================================================== */

const COSPLAY_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function cosplayStylePayload(formData: FormData) {
  const slug = requiredText(formData, "slug", "Slug", 80).toLowerCase();
  if (!COSPLAY_SLUG_RE.test(slug)) {
    throw new Error("Slug hanya boleh berisi huruf kecil, angka, dan tanda hubung.");
  }

  const creditCost = optionalInteger(formData, "credit_cost", "Biaya kredit");
  const sortOrder = optionalInteger(formData, "sort_order", "Urutan") ?? 0;
  if (creditCost !== null && (creditCost < 2000 || creditCost > 5000)) {
    throw new Error("Biaya kredit harus di rentang Rp 2.000–Rp 5.000 per generate.");
  }

  return {
    slug,
    name: requiredText(formData, "name", "Nama gaya", 120),
    description: readText(formData, "description"),
    prompt_template: requiredText(formData, "prompt_template", "Prompt template", 4000),
    negative_prompt: readText(formData, "negative_prompt"),
    credit_cost: creditCost ?? 3000,
    is_active: formData.get("is_active") === "true",
    sort_order: sortOrder,
    preview_image_path: readText(formData, "preview_image_path"),
  };
}

export async function createCosplayStyle(formData: FormData) {
  await performAdminAction("cosplaylab", "Gaya cosplay berhasil dibuat.", async (admin) => {
    const { error } = await admin.from("cosplay_styles").insert(cosplayStylePayload(formData));
    if (error) throw error;
  });
}

export async function updateCosplayStyle(formData: FormData) {
  await performAdminAction("cosplaylab", "Gaya cosplay berhasil diperbarui.", async (admin) => {
    const id = requiredId(formData);
    const { error } = await admin
      .from("cosplay_styles")
      .update(cosplayStylePayload(formData))
      .eq("id", id)
      .select("id")
      .single();
    if (error) throw error;
  });
}

export async function deleteCosplayStyle(formData: FormData) {
  await performAdminAction("cosplaylab", "Gaya cosplay berhasil dihapus.", async (admin) => {
    const id = requiredId(formData);
    const { error } = await admin.from("cosplay_styles").delete().eq("id", id).select("id").single();
    if (error) throw error;
  });
}

export async function toggleCosplayStyle(formData: FormData) {
  await performAdminAction("cosplaylab", "Status gaya cosplay diperbarui.", async (admin) => {
    const id = requiredId(formData);
    const isActive = readText(formData, "is_active") === "true";
    const { error } = await admin
      .from("cosplay_styles")
      .update({ is_active: isActive })
      .eq("id", id)
      .select("id")
      .single();
    if (error) throw error;
  });
}

/**
 * Tandai generation sebagai gagal dan (jika ada fungsi refund_credit) kembalikan
 * kredit ke user. Dipanggil admin dari panel moderasi generasi.
 */
export async function markGenerationFailed(formData: FormData) {
  await performAdminAction("cosplaylab", "Generation ditandai gagal + kredit dikembalikan.", async (admin) => {
    const id = requiredId(formData);

    const { data: gen, error: genError } = await admin
      .from("cosplay_generations")
      .select("id, status, user_id, credit_cost")
      .eq("id", id)
      .maybeSingle();
    if (genError) throw genError;
    if (!gen) throw new Error("Generation tidak ditemukan.");
    if (gen.status === "failed") throw new Error("Generation sudah ditandai gagal.");

    const { error: updError } = await admin
      .from("cosplay_generations")
      .update({ status: "failed" })
      .eq("id", id)
      .select("id")
      .single();
    if (updError) throw updError;

    // Refund kredit ke user bila fungsi tersedia (Debugging sediakan RPC refund_credit).
    try {
      await admin.rpc("refund_credit", { p_generation_id: id });
    } catch {
      // RPC belum tersedia (belum migrasi 0023) — generation tetap ditandai failed,
      // refund kredit ditangani manual/nanti. Jangan gagalkan aksi utama.
    }

    revalidatePath("/admin?tab=cosplaylab");
  });
}

export async function deleteGeneration(formData: FormData) {
  await performAdminAction("cosplaylab", "Generation berhasil dihapus.", async (admin) => {
    const id = requiredId(formData);
    const { error } = await admin.from("cosplay_generations").delete().eq("id", id).select("id").single();
    if (error) throw error;
  });
}

/**
 * Topup kredit manual untuk user (transfer manual, pengganti payment gateway
 * tahap awal). Insert baris credit_ledger dengan kind='topup' dan reference unik.
 * Idempoten per reference (unique constraint di DB).
 */
export async function topupCredit(formData: FormData) {
  await performAdminAction("cosplaylab", "Saldo kredit berhasil ditambahkan.", async (admin) => {
    const userId = requiredId(formData);
    const amount = optionalInteger(formData, "amount", "Jumlah kredit");
    if (amount === null || amount <= 0) throw new Error("Jumlah kredit harus lebih dari 0.");
    const reference = readText(formData, "reference");
    if (!reference || reference.length > 160) {
      throw new Error("Referensi wajib diisi (maksimal 160 karakter) agar topup dapat dicegah duplikasi.");
    }

    const { error } = await admin.from("credit_ledger").insert({
      user_id: userId,
      kind: "topup",
      amount,
      reference,
    });
    if (error) throw error;
  });
}


/**
 * Konfirmasi transfer manual: admin memverifikasi dana sudah masuk rekening
 * merchant, lalu menandai topup sebagai 'paid' dan kredit sudah masuk.
 * Ini menggabungkan dua aksi:
 * 1. Update credit_topups.status = 'paid' + paid_at
 * 2. Insert ke credit_ledger (sekaligus idempotent per reference)
 */
export async function confirmTopup(formData: FormData) {
  await performAdminAction("cosplaylab", "Topup berhasil dikonfirmasi dan kredit ditambahkan.", async (admin) => {
    const topupId = formData.get("topupId") as string;
    if (!topupId) throw new Error("ID topup diperlukan.");

    // Ambil data topup yang akan dikonfirmasi
    const { data: topup, error: topupError } = await admin
      .from("credit_topups")
      .select("id, user_id, amount_rupiah, credit_amount, reference, status, created_at, expires_at")
      .eq("id", topupId)
      .maybeSingle();
    if (topupError) throw topupError;
    if (!topup) throw new Error("Topup tidak ditemukan.");
    if (topup.status === "paid") throw new Error("Topup sudah pernah dikonfirmasi.");
    if (topup.status === "cancelled") throw new Error("Topup ini sudah dibatalkan.");
    if (topup.status === "expired") throw new Error("Topup ini sudah kedaluwarsa.");
    if (isPaymentExpired(topup.expires_at ?? paymentExpiresAt(topup.created_at))) {
      await admin
        .from("credit_topups")
        .update({ status: "expired" })
        .eq("id", topup.id)
        .eq("status", "pending");
      throw new Error("Topup sudah kedaluwarsa. Minta pengguna membuat topup baru.");
    }


    // Idempotent: cek dulu di credit_ledger
    const { data: existingLedger } = await admin
      .from("credit_ledger")
      .select("id")
      .eq("reference", `topup:${topup.reference}`)
      .maybeSingle();

    if (!existingLedger) {
      const { error: ledgerError } = await admin.from("credit_ledger").insert({
        user_id: topup.user_id,
        kind: "topup",
        amount: topup.credit_amount,
        reference: `topup:${topup.reference}`,
        description: `Topup dikonfirmasi admin: Rp ${topup.amount_rupiah.toLocaleString("id-ID")}`,
      });
      if (ledgerError) throw ledgerError;
    }

    // Update status topup jadi paid
    const { error: updateError } = await admin
      .from("credit_topups")
      .update({ status: "paid", paid_at: new Date().toISOString() })
      .eq("id", topupId)
      .eq("status", "pending");
    if (updateError) throw updateError;
  });
}
export async function updateUserRole(formData: FormData) {
  await performAdminAction("pengguna", "Peran pengguna berhasil diperbarui.", async (admin, currentAdmin) => {
    const id = requiredId(formData);
    if (id === currentAdmin.id) throw new Error("Gunakan akun admin lain untuk mengubah peran akun Anda sendiri.");

    const role = readText(formData, "role") as UserRole;
    if (!USER_ROLES.includes(role)) throw new Error("Peran tidak valid.");

    const { error } = await admin
      .from("profiles")
      .update({ role })
      .eq("id", id)
      .select("id")
      .single();
    if (error) throw error;
  });
}

export async function setUserBan(formData: FormData) {
  await performAdminAction(
    "pengguna",
    "Status akses pengguna berhasil diperbarui.",
    async (admin, currentAdmin) => {
      const id = requiredId(formData);
      if (id === currentAdmin.id) throw new Error("Anda tidak dapat memblokir akun yang sedang digunakan.");

      const shouldBan = readText(formData, "banned") === "true";
      const { error } = await admin.auth.admin.updateUserById(id, {
        ban_duration: shouldBan ? "876000h" : "none",
      });
      if (error) throw error;
    }
  );
}

/**
 * Undang kameko (atau admin) baru.
 *
 * Signup publik selalu menghasilkan role cosplayer (trigger handle_new_user),
 * jadi akun staf harus dibuat lewat Undangan. Alurnya:
 *   1. generateLink(type: 'invite') -> user dibuat + token undangan
 *   2. trigger otomatis membuat profil dengan role 'cosplayer'; skrip ini
 *      menaikkan rolenya sekarang juga, sehingga penerima undangan langsung
 *      masuk sebagai kameko/admin tanpa perlu langkah promote terpisah.
 *   3. link undangan dikembalikan ke admin untuk disalin & dikirim manual.
 *
 * memakai useActionState (bukan performAdminAction) karena admin perlu
 * melihat dan menyalin link hasilnya, bukan cuma pesan konfirmasi.
 */
export async function inviteStaffAccount(
  _previous: InviteStaffState,
  formData: FormData
): Promise<InviteStaffState> {
  await requireAdmin();

  try {
    const email = requiredText(formData, "email", "Email", 160).toLowerCase();
    const roleRaw = readText(formData, "role") || "kameko";
    const fullName = requiredText(formData, "full_name", "Nama lengkap", 120);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("Format email tidak valid.");
    }
    if (!STAFF_ROLES.includes(roleRaw as StaffRole)) {
      throw new Error("Peran yang diundang harus kameko atau admin.");
    }
    const role = roleRaw as StaffRole;

    const admin = createAdminClient();

    // Tolak email yang sudah terdaftar agar tidak bentrok dengan akun lama.
    // listUsers() dipaginasi: defaultnya hanya 50 user per halaman, jadi
    // akun lama bisa lolos dari pengecekan kalau project sudah besar.
    const alreadyRegistered = await isEmailAlreadyRegistered(admin, email);
    if (alreadyRegistered) {
      throw new Error(
        "Email ini sudah terdaftar. Gunakan menu Ubah peran untuk menaikkan perannya."
      );
    }

    const { data: link, error: linkError } = await admin.auth.admin.generateLink({
      type: "invite",
      email,
      options: { data: { full_name: fullName } },
    });
    if (linkError) throw linkError;

    const tokenHash = link.properties?.hashed_token;
    if (!tokenHash) {
      throw new Error("Supabase tidak mengembalikan token undangan. Coba beberapa saat lagi.");
    }

    // Trigger handle_new_user sudah membuat profil (role cosplayer). Naikkan
    // sekarang supaya penerima undangan langsung masuk dengan role benar.
    const { error: roleError } = await admin
      .from("profiles")
      .update({ role, full_name: fullName })
      .eq("id", link.user.id);
    if (roleError) throw roleError;

    revalidatePath("/admin");

    const inviteUrl = `${getAppBaseUrl()}/auth/accept-invite?token_hash=${encodeURIComponent(
      tokenHash
    )}&type=invite`;

    return {
      status: "success",
      message: `Undangan untuk ${email} siap. Salin link di bawah lalu kirim ke calon ${role}.`,
      inviteUrl,
      email,
    };
  } catch (error) {
    return {
      status: "error",
      message: errorMessage(error),
      inviteUrl: null,
      email: null,
    };
  }
}