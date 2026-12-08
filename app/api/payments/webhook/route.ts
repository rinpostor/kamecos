import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";
import {
  markDummyFullPaymentPaid,
  markDummyRefund,
  syncBookingPaymentStatus,
} from "@/lib/payment/service";
import {
  normalizeMidtransStatus,
  verifyMidtransSignature,
} from "@/lib/payment/midtrans";
import { notifyPaymentReceived } from "@/lib/notifications";

/**
 * Webhook pembayaran Midtrans (POST).
 *
 * Urutan penanganan (penting):
 *   1. Body wajib JSON object (null/array/string ditolak 400 — dulu `null`
 *      menyebabkan TypeError 500).
 *   2. Signature_key wajib valid (SHA512 order_id + status_code +
 *      gross_amount + ServerKey). Tanpa signature → 401/403.
 *   3. Refund/chargeback diproses SEBELUM early-return "already_paid", supaya
 *      refund atas transaksi lunas tetap tercatat (dulu diabaikan total).
 *   4. Booking tidak ditemukan → 200 "ignored" (bukan error Midtrans).
 *      Error DB transien → 5xx agar Midtrans retry.
 *   5. settlement/capture-accept → markDummyFullPaymentPaid(gateway midtrans).
 *   6. Idempotent per event: status akhir tidak berubah pada event berulang.
 *
 * Server key tidak pernah di-log.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ status: "error" }, { status: 400 });
  }

  // Body harus object (bukan null, array, atau primitif).
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    console.warn("[midtrans] webhook body bukan object, ditolak");
    return NextResponse.json({ status: "error" }, { status: 400 });
  }

  const notification = body as Record<string, unknown>;
  const signatureKey = String(notification.signature_key ?? "");

  if (!signatureKey) {
    console.warn("[midtrans] webhook tanpa signature key, ditolak");
    return NextResponse.json({ status: "error" }, { status: 401 });
  }

  const orderId = String(notification.order_id ?? "");
  const statusCode = String(notification.status_code ?? "");
  const grossAmount = String(notification.gross_amount ?? "");
  if (!orderId || !statusCode || !grossAmount) {
    console.warn("[midtrans] webhook tidak lengkap (order_id/status_code/gross_amount), ditolak");
    return NextResponse.json({ status: "error" }, { status: 400 });
  }

  const serverKey = process.env.MIDTRANS_SERVER_KEY;
  if (!serverKey) {
    console.warn("[midtrans] MIDTRANS_SERVER_KEY belum dikonfigurasi, webhook ditolak");
    return NextResponse.json({ status: "error" }, { status: 503 });
  }

  if (
    !verifyMidtransSignature(
      notification as unknown as {
        signature_key?: string;
        order_id?: string;
        status_code?: string;
        gross_amount?: string;
      },
      serverKey
    )
  ) {
    console.warn(`[midtrans] signature tidak cocok untuk order ${orderId}, ditolak`);
    return NextResponse.json({ status: "error" }, { status: 403 });
  }

  const { isPaidSuccess, isFailedTerminal, isRefund } = normalizeMidtransStatus(
    notification as unknown as { transaction_status?: string; fraud_status?: string }
  );

  // Resolve booking: gateway_ref = order_id (disimpan oleh prepareMidtransCheckout).
  const admin = createAdminClient();
  const { data: payment, error: payErr } = await admin
    .from("payments")
    .select("id, booking_id, payment_type, amount, status, gateway, gateway_ref")
    .eq("gateway_ref", orderId)
    .eq("payment_type", "full")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (payErr) {
    // Error DB transien (bukan "tidak ada baris"): balas 5xx supaya Midtrans
    // mencoba lagi. Dulu error ini dibalas 200 "ignored" → pembayaran hilang.
    console.error(`[midtrans] gagal membaca payments untuk order ${orderId}:`, payErr);
    return NextResponse.json({ status: "retry" }, { status: 500 });
  }

  if (!payment) {
    console.warn(
      `[midtrans] webhook order ${orderId} tidak ditemukan di payments (gateway_ref), diabaikan`
    );
    // Order memang tidak dikenal: 200 agar Midtrans berhenti retry.
    return NextResponse.json({ status: "ignored" });
  }

  const bookingId = String(payment.booking_id);
  const amountDb = Number(payment.amount);
  const grossNum = Number(grossAmount);

  // Nominal webhook pembayaran harus cocok DB (cegah order_id reuse / nominal
  // salah). Untuk refund/chargeback nominal bisa berbeda (refund sebagian),
  // jadi cek ini hanya berlaku untuk event pembayaran.
  if (!isRefund && isFinite(grossNum) && grossNum !== amountDb) {
    console.warn(
      `[midtrans] gross_amount ${grossAmount} tidak cocok DB ${amountDb} untuk booking ${bookingId}, ditolak`
    );
    return NextResponse.json({ status: "error" }, { status: 400 });
  }

  // Refund/chargeback WAJIB diproses sebelum early-return "already_paid",
  // kalau tidak refund atas transaksi lunas akan diabaikan selamanya.
  if (isRefund) {
    if (payment.status === "dikembalikan") {
      return NextResponse.json({ status: "already_refunded", bookingId, idempotent: true });
    }
    const result = await markDummyRefund({
      bookingId,
      gateway: "midtrans",
      gatewayRef: orderId,
    });
    await syncBookingPaymentStatus(bookingId);
    return NextResponse.json({ status: "refunded", bookingId, idempotent: result.idempotent });
  }

  // Idempotent: pembayaran yang sudah lunas tidak diproses ulang.
  if (payment.status === "dibayar") {
    return NextResponse.json({ status: "already_paid", bookingId });
  }

  if (isPaidSuccess) {
    const result = await markDummyFullPaymentPaid({
      bookingId,
      paymentRef: orderId || undefined,
      gateway: "midtrans",
    });
    await syncBookingPaymentStatus(bookingId);
    await notifyPaymentReceived(bookingId, orderId || undefined);
    return NextResponse.json({ status: "paid", bookingId, idempotent: result.idempotent });
  }

  if (isFailedTerminal) {
    // deny/cancel/expire: tidak mengubah status (tetap menunggu).
    return NextResponse.json({ status: "terminal_failed", bookingId });
  }

  // pending/challenge: tidak mengubah status.
  return NextResponse.json({ status: "pending", bookingId });
}
