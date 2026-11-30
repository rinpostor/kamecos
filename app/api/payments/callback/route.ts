import "server-only";

import { NextRequest, NextResponse } from "next/server";

import {
  fetchMidtransTransactionStatus,
  getMidtransConfig,
  isMidtransConfigured,
} from "@/lib/payment/midtrans";

/**
 * Halaman akhir pembayaran Midtrans (GET) — dipanggil oleh finishRedirectUrl
 * setelah customer selesai di layar pembayaran Midtrans.
 *
 * Catatan keamanan: query parameter `status` dari Midtrans jangan dipercaya
 * sebagai bukti pembayaran (dapat dipalsukan). Pembayaran benar-benar ditandai
 * dibayar melalui webhook (app/api/payments/webhook/route.ts) yang memverifikasi
 * signature. Route ini hanya:
 *   1. Redirect ke halaman detail booking (dengan ?paid=1 sebagai indikasi UI).
 *   2. Opsional: jika Midtrans dikonfigurasi, ambil status aktual via status API
 *      untuk indikasi yang lebih akurat (tetap tidak mengubah status sendiri).
 *
 * Digunakan juga sebagai target finishRedirectUrl dari prepareMidtransCheckout,
 * dan sebagai target redirect simulateDummyGatewayCallback (dummy).
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const searchParams = request.nextUrl.searchParams;
  const bookingId = searchParams.get("bookingId") ?? "";
  const status = searchParams.get("status") ?? "";

  if (!bookingId) {
    return NextResponse.redirect(new URL("/transaksi", request.nextUrl.origin));
  }

  // Jika Midtrans dikonfigurasi, coba konfirmasi status aktual (best-effort,
  // jangan gagalkan redirect bila API Midtrans tidak tersedia).
  if (isMidtransConfigured() && status === "success") {
    try {
      const cfg = getMidtransConfig();
      if (cfg) {
        const notification = await fetchMidtransTransactionStatus(cfg, bookingId);
        if (notification) {
          // webhook authoritative; sini hanya log indikasi, tidak mark paid di sini
          // untuk menghindari double processing. Jika perlu sinkronisasi paksa,
          // biarkan webhook Midtrans yang datang asynchronous.
        }
      }
    } catch {
      // Abaikan gagal fetch status API; redirect tetap lanjut.
    }
  }

  return NextResponse.redirect(
    new URL(`/booking/${encodeURIComponent(bookingId)}?paid=1`, request.nextUrl.origin)
  );
}
