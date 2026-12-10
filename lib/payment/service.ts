import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { createPaymentRef, DUMMY_PAYMENT_PROVIDER } from "@/lib/payment/dummy";
import { releaseBookingSlot } from "@/lib/booking";
import { isSlotReleasingStatus } from "@/lib/booking-shared";
import { PAYMENT_WINDOW_MINUTES } from "@/lib/payment/expiry";

export type PaymentStatus = "menunggu" | "dibayar" | "dikembalikan";

export type PaymentRow = {
  id: string;
  booking_id: string;
  payment_type: "full" | "refund";
  amount: number;
  status: PaymentStatus;
  gateway: string | null;
  gateway_ref: string | null;
  created_at: string;
  expires_at: string | null;
};

function getAdmin() {
  return createAdminClient();
}

export async function ensureDummyFullPayment(bookingId: string, amount: number) {
  const admin = getAdmin();

  const { data: existing } = await admin
    .from("payments")
    .select("id, booking_id, payment_type, amount, status, gateway, gateway_ref, created_at")
    .eq("booking_id", bookingId)
    .eq("payment_type", "full")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existing) {
    // Pastikan payment full pending punya referensi dummy agar bisa diinstruksikan.
    if (!existing.gateway_ref) {
      const ref = createPaymentRef(bookingId);
      const { data: updated } = await admin
        .from("payments")
        .update({ gateway: "manual", gateway_ref: ref })
        .eq("id", existing.id)
        .select("id, booking_id, payment_type, amount, status, gateway, gateway_ref, created_at")
        .single();
      return (updated ?? existing) as PaymentRow;
    }
    // Normalisasi gateway ke manual HANYA untuk baris lama tanpa gateway.
    // Baris ber-gateway 'midtrans' (order_id juga berprefix KMC-) tidak boleh
    // diubah jadi manual: rekonsiliasi webhook butuh gateway aslinya.
    if (existing.gateway == null && String(existing.gateway_ref || "").startsWith("KMC-")) {
      const { data: updated } = await admin
        .from("payments")
        .update({ gateway: "manual" })
        .eq("id", existing.id)
        .select("id, booking_id, payment_type, amount, status, gateway, gateway_ref, created_at")
        .single();
      return (updated ?? existing) as PaymentRow;
    }
    return existing as PaymentRow;
  }

  const ref = createPaymentRef(bookingId);
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
  const payload: Record<string, unknown> = {
    booking_id: bookingId,
    payment_type: "full",
    amount,
    status: "menunggu",
    gateway: "manual",
    gateway_ref: ref,
    expires_at: expiresAt,
  };

  let { data, error } = await admin
    .from("payments")
    .insert(payload)
    .select("id, booking_id, payment_type, amount, status, gateway, gateway_ref, created_at")
    .single();

  // Fallback jika enum gateway "manual" belum diterapkan di DB: simpan tanpa gateway.
  if (error && /gateway|invalid input value for enum|manual/i.test(error.message || "")) {
    const retry = { ...payload };
    delete retry.gateway;
    const res = await admin
      .from("payments")
      .insert(retry)
      .select("id, booking_id, payment_type, amount, status, gateway, gateway_ref, created_at")
      .single();
    data = res.data;
    error = res.error;
  }

  if (error) throw error;
  return data as PaymentRow;
}

/**
 * Sinkronkan bookings.payment_status berdasarkan status pembayaran terkait.
 * - Jika ada payment refund berstatus dikembalikan => booking dikembalikan
 * - Jika payment full berstatus dibayar => booking dibayar
 * - Selain itu => menunggu
 */
export async function syncBookingPaymentStatus(bookingId: string) {
  const admin = getAdmin();

  const { data: payments, error } = await admin
    .from("payments")
    .select("payment_type,status,created_at")
    .eq("booking_id", bookingId)
    .order("created_at", { ascending: false });

  if (error) throw error;

  const list = payments ?? [];
  const hasRefunded = list.some(
    (p) => p.payment_type === "refund" && p.status === "dikembalikan"
  );
  const hasPaidFull = list.some(
    (p) => p.payment_type === "full" && p.status === "dibayar"
  );

  const next: PaymentStatus = hasRefunded
    ? "dikembalikan"
    : hasPaidFull
      ? "dibayar"
      : "menunggu";

  const { error: upErr } = await admin
    .from("bookings")
    .update({ payment_status: next })
    .eq("id", bookingId);

  if (upErr) throw upErr;
  return next;
}

export async function markDummyFullPaymentPaid(params: {
  bookingId: string;
  paymentRef?: string | null;
  /** Gateway aktual saat menandai dibayar (default manual/dummy). */
  gateway?: "manual" | "midtrans";
}) {
  const admin = getAdmin();
  const { bookingId, paymentRef } = params;
  const gateway = params.gateway ?? "manual";

  // Ambil booking untuk amount fallback
  const { data: booking, error: bErr } = await admin
    .from("bookings")
    .select("id,total_amount,payment_status,status,kameko_payout,kameko_id")
    .eq("id", bookingId)
    .single();
  if (bErr || !booking) throw bErr ?? new Error("Booking tidak ditemukan");

  let payment: PaymentRow | null = null;

  if (paymentRef) {
    const { data } = await admin
      .from("payments")
      .select("id, booking_id, payment_type, amount, status, gateway, gateway_ref, created_at")
      .eq("booking_id", bookingId)
      .eq("gateway_ref", paymentRef)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    payment = (data as PaymentRow | null) ?? null;
  }

  if (!payment) {
    payment = await ensureDummyFullPayment(bookingId, Number(booking.total_amount ?? 0));
  }

  if (payment.status === "dibayar") {
    const synced = await syncBookingPaymentStatus(bookingId);
    if (booking.status === "selesai") {
      try {
        await admin.rpc("record_kameko_payout_credit", { p_booking_id: bookingId });
      } catch (rpcErr) {
        console.error("[wallet] gagal mencatat kredit payout (idempotent):", rpcErr);
      }
    }
    return { ok: true, idempotent: true, payment, bookingPaymentStatus: synced };
  }
  if (payment.status === "dikembalikan") {
    const synced = await syncBookingPaymentStatus(bookingId);
    return {
      ok: false,
      reason: "already_refunded",
      payment,
      bookingPaymentStatus: synced,
    } as const;
  }

  const { data: updated, error: uErr } = await admin
    .from("payments")
    .update({ status: "dibayar", gateway })
    .eq("id", payment.id)
    .select("id, booking_id, payment_type, amount, status, gateway, gateway_ref, created_at")
    .single();

  if (uErr) throw uErr;

  const synced = await syncBookingPaymentStatus(bookingId);

  // Catat kredit payout ke wallet_transactions kalau booking sudah selesai
  // dan pembayaran baru saja dibayar. record_kameko_payout_credit hanya bisa
  // dipanggil service_role (migrasi 0019), jadi pakai admin client.
  if (booking.status === "selesai") {
    try {
      await admin.rpc("record_kameko_payout_credit", { p_booking_id: bookingId });
    } catch (rpcErr) {
      console.error("[wallet] gagal mencatat kredit payout:", rpcErr);
    }
  }

  return {
    ok: true,
    idempotent: false,
    payment: updated as PaymentRow,
    bookingPaymentStatus: synced,
  };
}

export async function markDummyRefund(params: {
  bookingId: string;
  amount?: number;
  /** Gateway aktual refund (default manual/dummy). */
  gateway?: "manual" | "midtrans";
  /** Referensi refund dari gateway (default dibangkitkan RFND-). */
  gatewayRef?: string | null;
}) {
  const admin = getAdmin();
  const { bookingId } = params;
  const gateway = params.gateway ?? "manual";

  const { data: booking, error: bErr } = await admin
    .from("bookings")
    .select("id,total_amount,payment_status,status,kameko_payout,kameko_id,availability_id")
    .eq("id", bookingId)
    .single();
  if (bErr || !booking) throw bErr ?? new Error("Booking tidak ditemukan");

  // Jika sudah dikembalikan (ada refund paid/dikembalikan record), idempotent
  const { data: existingRefund } = await admin
    .from("payments")
    .select("id, booking_id, payment_type, amount, status, gateway, gateway_ref, created_at")
    .eq("booking_id", bookingId)
    .eq("payment_type", "refund")
    .eq("status", "dikembalikan")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existingRefund) {
    const synced = await syncBookingPaymentStatus(bookingId);
    return { ok: true, idempotent: true, refund: existingRefund as PaymentRow, bookingPaymentStatus: synced };
  }

  const amount = typeof params.amount === "number" ? params.amount : Number(booking.total_amount ?? 0);
  const ref = params.gatewayRef?.trim()
    ? params.gatewayRef.trim()
    : `RFND-${bookingId.replace(/-/g, "").slice(0, 8).toUpperCase()}-${Date.now().toString(36).toUpperCase().slice(-5)}`;

  const refundPayload: Record<string, unknown> = {
    booking_id: bookingId,
    payment_type: "refund",
    amount,
    status: "dikembalikan",
    gateway,
    gateway_ref: ref,
  };

  let { data: refund, error: rErr } = await admin
    .from("payments")
    .insert(refundPayload)
    .select("id, booking_id, payment_type, amount, status, gateway, gateway_ref, created_at")
    .single();

  if (rErr && /gateway|invalid input value for enum|manual/i.test(rErr.message || "")) {
    const retry = { ...refundPayload };
    delete retry.gateway;
    const res = await admin
      .from("payments")
      .insert(retry)
      .select("id, booking_id, payment_type, amount, status, gateway, gateway_ref, created_at")
      .single();
    refund = res.data;
    rErr = res.error;
  }

  if (rErr) throw rErr;

  // Tandai payment full terakhir sebagai dikembalikan juga agar riwayat jelas (best-effort)
  const { data: full } = await admin
    .from("payments")
    .select("id,status")
    .eq("booking_id", bookingId)
    .eq("payment_type", "full")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (full && full.status === "dibayar") {
    await admin.from("payments").update({ status: "dikembalikan" }).eq("id", full.id);
  }

  // Catat debit payout HANYA bila kredit payout pernah tercatat (booking
  // selesai + dibayar). Refund booking yang belum selesai tidak boleh
  // membuat saldo kameko negatif.
  const { data: existingCredit } = await admin
    .from("wallet_transactions")
    .select("id")
    .eq("booking_id", bookingId)
    .eq("txn_type", "kredit")
    .maybeSingle();
  if (existingCredit) {
    const { data: existingDebit } = await admin
      .from("wallet_transactions")
      .select("id")
      .eq("booking_id", bookingId)
      .eq("txn_type", "debit")
      .maybeSingle();
    if (!existingDebit) {
      const debitAmount = Number(booking.kameko_payout ?? booking.total_amount ?? 0);
      const { error: debitErr } = await admin.from("wallet_transactions").insert({
        kameko_id: booking.kameko_id,
        booking_id: bookingId,
        amount: debitAmount,
        txn_type: "debit",
        status: "selesai",
        description: "Pengembalian dana sesi",
        reference: "refund:" + bookingId,
      });
      if (debitErr) console.error("[wallet] gagal mencatat debit refund:", debitErr);
    }
  }

  // Booking jadi terminal 'direfund' dan slot jadwalnya dibebaskan.
  // 'selesai' tidak diubah (sesi sudah terjadi; hanya uangnya kembali).
  if (!isSlotReleasingStatus(String(booking.status)) && booking.status !== "selesai") {
    await admin.from("bookings").update({ status: "direfund" }).eq("id", bookingId);
  }
  await releaseBookingSlot(bookingId, booking.availability_id);

  const synced = await syncBookingPaymentStatus(bookingId);
  return { ok: true, idempotent: false, refund: refund as PaymentRow, bookingPaymentStatus: synced };
}

export async function getPaymentByRef(ref: string) {
  const admin = getAdmin();
  const { data, error } = await admin
    .from("payments")
    .select("id, booking_id, payment_type, amount, status, gateway, gateway_ref, created_at")
    .eq("gateway_ref", ref)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return (data as PaymentRow | null) ?? null;
}

/**
 * Perpanjang jendela bayar sebuah payment dari sekarang. Dipakai halaman bayar
 * saat QRIS kedaluwarsa supaya booking tidak menggantung tanpa jalur bayar.
 */
export async function extendPaymentWindow(paymentId: string, minutes = PAYMENT_WINDOW_MINUTES): Promise<void> {
  if (!paymentId) return;
  const admin = createAdminClient();
  await admin
    .from("payments")
    .update({ expires_at: new Date(Date.now() + minutes * 60 * 1000).toISOString() })
    .eq("id", paymentId);
}

/**
 * Ambil payment full terbaru dari daftar payment sebuah booking.
 * Murni fungsi baca: tidak menyentuh DB, aman dipakai di Server Component.
 */
export function getFullPayment(
  payments: Array<Pick<PaymentRow, "payment_type" | "created_at"> & Partial<PaymentRow>> | null | undefined
): PaymentRow | null {
  const fulls = (payments ?? []).filter((p) => p.payment_type === "full");
  if (fulls.length === 0) return null;
  return fulls.reduce((latest, p) => (p.created_at > latest.created_at ? p : latest)) as PaymentRow;
}

/** Payment full dummy dianggap terbayar saat statusnya dibayar. */
export function isDummyPaid(payment: Pick<PaymentRow, "status"> | null | undefined): boolean {
  return payment?.status === "dibayar";
}

/**
 * Payment full dummy dianggap direfund saat statusnya dikembalikan.
 * markDummyRefund menandai payment full terakhir menjadi dikembalikan,
 * jadi cek pada baris full ini konsisten dengan syncBookingPaymentStatus.
 */
export function isDummyRefunded(payment: Pick<PaymentRow, "status"> | null | undefined): boolean {
  return payment?.status === "dikembalikan";
}

export function getDummyProviderLabel() {
  return DUMMY_PAYMENT_PROVIDER;
}

/**
 * Siapkan pembayaran Midtrans untuk baris payment full booking ini.
 * Menyimpan gateway='midtrans' + gateway_ref=order_id supaya webhook bisa
 * me-resolve booking dari order_id. amount SELALU dari server (parameter
 * pemanggil membaca DB), bukan input browser.
 */
export async function attachMidtransOrder(params: {
  bookingId: string;
  amount: number;
  orderId: string;
}): Promise<PaymentRow> {
  const admin = getAdmin();
  const { bookingId, amount, orderId } = params;

  const { data: existing } = await admin
    .from("payments")
    .select("id, booking_id, payment_type, amount, status, gateway, gateway_ref, created_at")
    .eq("booking_id", bookingId)
    .eq("payment_type", "full")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existing) {
    const { data: updated, error } = await admin
      .from("payments")
      .update({ gateway: "midtrans", gateway_ref: orderId, amount })
      .eq("id", existing.id)
      .select("id, booking_id, payment_type, amount, status, gateway, gateway_ref, created_at")
      .single();
    if (error) throw error;
    return updated as PaymentRow;
  }

  const { data, error } = await admin
    .from("payments")
    .insert({
      booking_id: bookingId,
      payment_type: "full",
      amount,
      status: "menunggu",
      gateway: "midtrans",
      gateway_ref: orderId,
      expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
    })
    .select("id, booking_id, payment_type, amount, status, gateway, gateway_ref, created_at")
    .single();
  if (error) throw error;
  return data as PaymentRow;
}
