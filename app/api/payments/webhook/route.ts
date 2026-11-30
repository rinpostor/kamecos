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
 * Midtrans mengirim HTTP notification saat status transaksi berubah. Webhook
 * ini:
 *   1. Wajib verifikasi signature_key (SHA512 order_id + status_code +
 *      gross_amount + ServerKey). Tanpa signature → 401/403, tidak percaya
 *      payload.
 *   2. Resolve booking dari order_id yang tersimpan di payments.gateway_ref.
 *   3. Idempotent: kalau payment sudah dibayar → skip (tidak dobel kredit).
 *   4. settlement/capture-accept → markDummyFullPaymentPaid(gateway midtrans).
 *   5. refund/chargeback → markDummyRefund(gateway midtrans).
 *   6. Terus selalu 200 cepat (Midtrans retry bila non-200). Jangan membiarkan
 *      logika gagal membuat Midtrans terus-menerus mencoba.
 *
 * Log semua transaksi tanpa mencetak secret (server key tidak pernah di-log).
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ status: "error" }, { status: 400 });
  }

  const notification = body as Record<string, unknown>;
  const signatureKey = String(notification.signature_key ?? "");

  if (!signatureKey) {
    console.warn("[midtrans] webhook tanpa signature key, ditolak");
    return NextResponse.json({ status: "error" }, { status: 401 });
  }

  // Skema Midtrans terkini: SHA512(order_id + status_code + gross_amount +
  // ServerKey). Signature dicek sebelum percaya field apa pun di payload.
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

  if (!verifyMidtransSignature(notification as unknown as { signature_key?: string; order_id?: string; status_code?: string; gross_amount?: string }, serverKey)) {
    console.warn(`[midtrans] signature tidak cocok untuk order ${orderId}, ditolak`);
    return NextResponse.json({ status: "error" }, { status: 403 });
  }

  const { isPaidSuccess, isFailedTerminal, isRefund } =
    normalizeMidtransStatus(notification as unknown as { transaction_status?: string; fraud_status?: string });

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

  if (payErr || !payment) {
    console.warn(
      `[midtrans] webhook order ${orderId} tidak ditemukan di payments (gateway_ref), diabaikan`
    );
    // Return 200 agar Midtrans tidak retry webhook yang tidak relevan.
    return NextResponse.json({ status: "ignored" });
  }

  const bookingId = String(payment.booking_id);
  const amountDb = Number(payment.amount);
  const grossNum = Number(grossAmount);

  // Jika nominal webhook tidak cocok DB → tolak rekonsiliasi (kemungkinan
  // order_id direuse atau penomoran tidak sesuai), jangan mark paid.
  if (isFinite(grossNum) && grossNum !== amountDb) {
    console.warn(
      `[midtrans] gross_amount ${grossAmount} tidak cocok DB ${amountDb} untuk booking ${bookingId}, ditolak`
    );
    return NextResponse.json({ status: "error" }, { status: 400 });
  }

  // Idempotent: kalau sudah dibayar, tidak apa-apa (skip).
  if (payment.status === "dibayar") {
    return NextResponse.json({ status: "already_paid", bookingId });
  }

  if (isRefund) {
    // Refund/chargeback: tandai refund, gabungkan ke existing full jika dibayar.
    const result = await markDummyRefund({
      bookingId,
      gateway: "midtrans",
      gatewayRef: orderId,
    });
    await syncBookingPaymentStatus(bookingId);
    return NextResponse.json({ status: "refunded", bookingId, idempotent: result.idempotent });
  }

  if (isPaidSuccess || isFailedTerminal) {
    // settlement/capture-accept → dibayar; deny/cancel/expire → skip mark (tetap menunggu)
    if (isPaidSuccess) {
      const result = await markDummyFullPaymentPaid({
        bookingId,
        paymentRef: orderId || undefined,
        gateway: "midtrans",
      });
      await syncBookingPaymentStatus(bookingId);

      // Notifikasi pembayaran ke admin, cosplayer, dan kameko
      await notifyPaymentReceived(bookingId, orderId || undefined);

      return NextResponse.json({ status: "paid", bookingId, idempotent: result.idempotent });
    }
    // Terminal gagal: tidak mengubah status (tetap menunggu).
    return NextResponse.json({ status: "terminal_failed", bookingId });
  }

  // Default (pending/challenge): tidak mengubah status.
  return NextResponse.json({ status: "pending", bookingId });
}
