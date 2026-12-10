"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAuth } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  attachMidtransOrder,
  ensureDummyFullPayment,
  markDummyFullPaymentPaid,
  markDummyRefund,
} from "@/lib/payment/service";
import { isDummyPaymentEnabled } from "@/lib/payment/dummy";
import { createSnapTransaction, getMidtransConfig } from "@/lib/payment/midtrans";
import { createMidtransOrderId } from "@/lib/booking-shared";
import { notifyPaymentReceived, notifyBookingStatusChanged } from "@/lib/notifications";
import { recordPromotionEvent } from "@/lib/promotion";
import { imageExtension, sniffImageMime } from "@/lib/uploads/image-sniff";

import { MAX_PAYMENT_PROOF_BYTES } from "@/lib/uploads/limits";

export type PaymentActionState = {
  ok: boolean;
  message?: string;
};

const DUMMY_DISABLED_MESSAGE =
  "Konfirmasi pembayaran manual dinonaktifkan. Pembayaran diverifikasi admin atau gateway.";

/** Jalur dummy/manual hanya untuk demo; di production wajib verifikasi admin/gateway. */
function assertDummyEnabled() {
  if (!isDummyPaymentEnabled()) throw new Error(DUMMY_DISABLED_MESSAGE);
}

async function getBookingForUser(bookingId: string, userId: string) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("bookings")
    .select("id, cosplayer_id, kameko_id, total_amount, payment_status, status")
    .eq("id", bookingId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  if (data.cosplayer_id !== userId && data.kameko_id !== userId) return "forbidden" as const;
  return data;
}

/**
 * Catat klaim transfer dari pemilik booking. Status pembayaran TETAP 'menunggu'
 * dan status booking tidak berubah — hanya admin/gateway tervalidasi yang boleh
 * menandai lunas. Idempoten: klaim kedua tidak mengubah timestamp.
 */
async function recordPaymentClaim(bookingId: string) {
  const admin = createAdminClient();
  const { error } = await admin
    .from("bookings")
    .update({ payment_claimed_at: new Date().toISOString() })
    .eq("id", bookingId)
    .is("payment_claimed_at", null);
  // Kolom belum ada (migrasi belum diterapkan): klaim tetap tersampaikan lewat
  // redirect, jadi tidak perlu menggagalkan aksi pengguna.
  if (error && error.code !== "42703" && error.code !== "PGRST204") throw error;
}

export async function prepareDummyCheckout(bookingId: string) {
  assertDummyEnabled();
  const user = await requireAuth();
  const booking = await getBookingForUser(bookingId, user.id);
  if (!booking) throw new Error("Booking tidak ditemukan");
  if (booking === "forbidden") throw new Error("Akses ditolak");
  if (booking.cosplayer_id !== user.id) throw new Error("Hanya cosplayer yang dapat melakukan pembayaran booking ini");

  const payment = await ensureDummyFullPayment(bookingId, Number(booking.total_amount ?? 0));
  revalidatePath(`/booking/${bookingId}`);
  revalidatePath(`/booking/${bookingId}/bayar`);
  revalidatePath("/transaksi");
  return payment;
}

/**
 * Pemilik booking mengirim klaim transfer. Tidak menandai lunas dan tidak
 * membuat baris pembayaran apa pun, jadi aman di production.
 */
export async function claimManualPayment(formData: FormData): Promise<void> {
  const bookingId = String(formData.get("bookingId") ?? "");
  if (!bookingId) throw new Error("Booking ID diperlukan");

  const user = await requireAuth();
  const booking = await getBookingForUser(bookingId, user.id);
  if (!booking) throw new Error("Booking tidak ditemukan");
  if (booking === "forbidden") throw new Error("Akses ditolak");
  if (booking.cosplayer_id !== user.id) throw new Error("Hanya cosplayer yang dapat mengonfirmasi pembayaran ini");

  await recordPaymentClaim(bookingId);

  revalidatePath(`/booking/${bookingId}`);
  revalidatePath(`/booking/${bookingId}/bayar`);
  revalidatePath("/transaksi");

  redirect(`/booking/${bookingId}/bayar?claim=1`);
}

/**
 * Unggah bukti transfer untuk booking milik cosplayer.
 *
 * Bukti disimpan di bucket privat `payment-proofs` dan hanya dipakai admin
 * sebagai bahan verifikasi. Status pembayaran tetap 'menunggu' — unggah bukti
 * bukan pelunasan.
 */
export async function uploadPaymentProof(formData: FormData): Promise<void> {
  const bookingId = String(formData.get("bookingId") ?? "");
  const backWithError = (message: string): never =>
    redirect(`/booking/${bookingId}/bayar?proofError=${encodeURIComponent(message)}`);

  if (!bookingId) throw new Error("Booking ID diperlukan");

  const file = formData.get("proof");
  if (!(file instanceof File) || file.size === 0) {
    return backWithError("Pilih berkas bukti pembayaran terlebih dahulu.");
  }
  if (file.size > MAX_PAYMENT_PROOF_BYTES) {
    return backWithError(
      `Ukuran berkas maksimum ${Math.round(MAX_PAYMENT_PROOF_BYTES / (1024 * 1024))} MB. Berkas ini ${(file.size / (1024 * 1024)).toFixed(1)} MB.`,
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const detectedMime = sniffImageMime(bytes);
  if (!detectedMime) {
    return backWithError("Isi berkas bukan gambar JPG, PNG, atau WebP yang valid.");
  }

  const user = await requireAuth();
  const booking = await getBookingForUser(bookingId, user.id);
  if (!booking) throw new Error("Booking tidak ditemukan");
  if (booking === "forbidden") throw new Error("Akses ditolak");
  if (booking.cosplayer_id !== user.id) throw new Error("Hanya cosplayer pemilik booking yang dapat mengunggah bukti");

  const admin = createAdminClient();
  const path = `${user.id}/${bookingId}-${Date.now()}.${imageExtension(detectedMime)}`;
  const { error: uploadError } = await admin.storage
    .from("payment-proofs")
    .upload(path, bytes, { contentType: detectedMime, upsert: true });

  if (uploadError) {
    console.error("Unggah bukti pembayaran gagal:", uploadError);
    return backWithError("Gagal mengunggah bukti pembayaran. Coba lagi.");
  }

  const { error: updateError } = await admin
    .from("bookings")
    .update({
      payment_proof_path: path,
      payment_proof_uploaded_at: new Date().toISOString(),
      payment_claimed_at: new Date().toISOString(),
    })
    .eq("id", bookingId);

  if (updateError) {
    console.error("Simpan bukti pembayaran gagal:", updateError);
    return backWithError("Bukti terunggah tetapi gagal disimpan. Coba lagi.");
  }

  revalidatePath(`/booking/${bookingId}`);
  revalidatePath(`/booking/${bookingId}/bayar`);
  revalidatePath("/transaksi");
  revalidatePath("/admin");

  redirect(`/booking/${bookingId}/bayar?proof=1`);
}

/** Alias lama (kompatibilitas): kini hanya mencatat klaim, bukan pelunasan. */
export async function confirmDummyTransfer(formData: FormData): Promise<void> {
  return claimManualPayment(formData);
}
/**
 * Simulasi callback gateway dummy. Hanya demo: tetap mencatat klaim, bukan
 * melunasi. Pelunasan hanya lewat adminVerifyPayment atau webhook tervalidasi.
 */
export async function simulateDummyGatewayCallback(formData: FormData): Promise<void> {
  const bookingId = String(formData.get("bookingId") ?? "");
  const ref = String(formData.get("ref") ?? "");
  if (!bookingId) throw new Error("Booking ID diperlukan");

  assertDummyEnabled();

  const user = await requireAuth();
  const booking = await getBookingForUser(bookingId, user.id);
  if (!booking) throw new Error("Booking tidak ditemukan");
  if (booking === "forbidden") throw new Error("Akses ditolak");
  if (booking.cosplayer_id !== user.id) throw new Error("Akses ditolak");

  await recordPaymentClaim(bookingId);

  revalidatePath(`/booking/${bookingId}`);
  revalidatePath(`/booking/${bookingId}/bayar`);
  revalidatePath("/transaksi");

  redirect(
    `/api/payments/callback?bookingId=${encodeURIComponent(bookingId)}&status=success&ref=${encodeURIComponent(ref || "")}`
  );
}

export async function refundBookingDummy(formData: FormData): Promise<void> {
  const bookingId = String(formData.get("bookingId") ?? "");
  if (!bookingId) throw new Error("Booking ID diperlukan");

  const user = await requireAuth();
  if (user.role !== "admin") throw new Error("Hanya admin yang dapat memproses refund dasar");

  await markDummyRefund({ bookingId });

  notifyBookingStatusChanged(bookingId, "booking_rejected");

  revalidatePath(`/booking/${bookingId}`);
  revalidatePath(`/booking/${bookingId}/bayar`);
  revalidatePath("/transaksi");
  revalidatePath("/admin");
}

/** Admin verifikasi pembayaran booking: tandai dibayar & konfirmasi booking. */
export async function adminVerifyPayment(formData: FormData): Promise<void> {
  const bookingId = String(formData.get("bookingId") ?? "");
  if (!bookingId) throw new Error("Booking ID diperlukan");

  const user = await requireAuth();
  if (user.role !== "admin") throw new Error("Hanya admin yang dapat memverifikasi pembayaran.");

  const admin = createAdminClient();
  const { data: booking, error: bErr } = await admin
    .from("bookings")
    .select("id, cosplayer_id, kameko_id, total_amount, payment_status, status")
    .eq("id", bookingId)
    .single();
  if (bErr || !booking) throw new Error("Booking tidak ditemukan");

  if (booking.payment_status === "dibayar") {
    revalidatePath(`/booking/${bookingId}`);
    revalidatePath(`/booking/${bookingId}/bayar`);
    revalidatePath("/transaksi");
    revalidatePath("/admin");
    return;
  }

  await markDummyFullPaymentPaid({ bookingId });

  const { error: uErr } = await admin
    .from("bookings")
    .update({ status: "dikonfirmasi" })
    .eq("id", bookingId)
    .eq("status", "menunggu_konfirmasi");

  if (uErr) throw uErr;

  if (booking.kameko_id) {
    void recordPromotionEvent(booking.kameko_id, "booking_paid", { bookingId });
  }

  notifyPaymentReceived(bookingId);

  revalidatePath(`/booking/${bookingId}`);
  revalidatePath(`/booking/${bookingId}/bayar`);
  revalidatePath("/transaksi");
  revalidatePath("/admin");
}

/**
 * Cosplayer mengajukan refund dari halaman bayar.
 * Refund dicatat lewat markDummyRefund (baris payment refund + status booking),
 * bukan pelunasan.
 */
export async function requestDummyRefund(formData: FormData): Promise<void> {
  const bookingId = String(formData.get("bookingId") ?? "");
  if (!bookingId) throw new Error("Booking ID diperlukan");

  const user = await requireAuth();
  const booking = await getBookingForUser(bookingId, user.id);
  if (!booking) throw new Error("Booking tidak ditemukan");
  if (booking === "forbidden") throw new Error("Akses ditolak");
  if (booking.cosplayer_id !== user.id) throw new Error("Hanya cosplayer yang dapat mengajukan refund booking ini");

  await markDummyRefund({ bookingId });

  notifyBookingStatusChanged(bookingId, "booking_rejected");

  revalidatePath(`/booking/${bookingId}`);
  revalidatePath(`/booking/${bookingId}/bayar`);
  revalidatePath("/transaksi");

  redirect(`/booking/${bookingId}?refund=1`);
}

/** Admin menandai refund selesai diproses dari halaman bayar. */
export async function adminMarkDummyRefund(formData: FormData): Promise<void> {
  return refundBookingDummy(formData);
}

export type MidtransCheckoutState = {
  ok: boolean;
  message?: string;
  /** Token Snap untuk window.snap.pay(token) di browser. */
  token?: string;
  redirectUrl?: string;
  orderId?: string;
};

/**
 * Checkout Midtrans Snap. Hanya cosplayer pemilik booking, hanya saat belum
 * dibayar/direfund. Nominal SELALU dari DB (baris payment full / total booking).
 * order_id unik per percobaan agar retry tidak collide di Midtrans.
 * Verifikasi pembayaran tetap otoritatif dari webhook, bukan dari callback UI.
 */
export async function prepareMidtransCheckout(
  _prev: MidtransCheckoutState | null,
  formData: FormData
): Promise<MidtransCheckoutState> {
  const bookingId = String(formData.get("bookingId") ?? "");
  if (!bookingId) return { ok: false, message: "ID booking diperlukan." };

  const cfg = getMidtransConfig();
  if (!cfg) {
    return {
      ok: false,
      message: "Midtrans belum dikonfigurasi. Gunakan QRIS atau transfer manual di bawah.",
    };
  }

  const user = await requireAuth();
  const booking = await getBookingForUser(bookingId, user.id);
  if (!booking) return { ok: false, message: "Booking tidak ditemukan." };
  if (booking === "forbidden") return { ok: false, message: "Akses ditolak." };
  if (booking.cosplayer_id !== user.id) {
    return { ok: false, message: "Hanya cosplayer yang dapat melakukan pembayaran booking ini." };
  }
  if (booking.payment_status === "dibayar") {
    return { ok: false, message: "Booking ini sudah dibayar." };
  }
  if (booking.payment_status === "dikembalikan") {
    return { ok: false, message: "Booking ini sudah direfund." };
  }

  const admin = createAdminClient();

  // Pastikan baris payment full ada (reuse ref dummy bila sudah pernah dibuat),
  // lalu ambil nominal dari DB — bukan dari browser.
  const ensured = await ensureDummyFullPayment(bookingId, Number(booking.total_amount ?? 0));
  const amount = Number(ensured.amount ?? booking.total_amount ?? 0);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, message: "Nominal booking tidak valid." };
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("full_name")
    .eq("id", user.id)
    .maybeSingle();

  const appUrl = (
    process.env.APP_URL ??
    process.env.NEXT_PUBLIC_APP_URL ??
    process.env.NEXT_PUBLIC_SITE_URL ??
    "http://localhost:3000"
  ).replace(/\/$/, "");

  const orderId = createMidtransOrderId(bookingId);

  try {
    const snap = await createSnapTransaction(cfg, {
      orderId,
      grossAmount: amount,
      customer: {
        first_name: (profile?.full_name as string | null) ?? "Cosplayer",
        email: user.email || undefined,
      },
      itemDetails: [
        {
          id: bookingId,
          price: amount,
          quantity: 1,
          name: "Booking sesi foto Kamecos",
        },
      ],
      enabledPayments: [
        "qris",
        "gopay",
        "shopeepay",
        "bca_va",
        "bni_va",
        "bri_va",
        "permata_va",
        "echannel",
      ],
      finishRedirectUrl: `${appUrl}/api/payments/callback?bookingId=${encodeURIComponent(bookingId)}`,
      expiryMinutes: 60,
    });

    // Simpan mapping order_id -> booking HANYA setelah Snap transaction sukses,
    // supaya order_id yang gagal tidak meninggalkan jejak rekonsiliasi palsu.
    await attachMidtransOrder({ bookingId, amount, orderId });

    revalidatePath(`/booking/${bookingId}/bayar`);
    return { ok: true, token: snap.token, redirectUrl: snap.redirect_url, orderId };
  } catch (e) {
    console.error("[midtrans] gagal membuat transaksi Snap:", e);
    return {
      ok: false,
      message: "Gagal menyiapkan pembayaran Midtrans. Coba lagi atau gunakan transfer manual.",
    };
  }
}
