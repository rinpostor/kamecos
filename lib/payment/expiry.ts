/**
 * Jendela waktu pembayaran: 5 menit sejak transaksi dibuat.
 * Dipakai bersama oleh halaman bayar (booking, promosi, topup) supaya
 * perilaku kadaluarsa konsisten di server dan klien.
 */
export const PAYMENT_WINDOW_MINUTES = 5;
const PAYMENT_WINDOW_MS = PAYMENT_WINDOW_MINUTES * 60 * 1000;

/** Hitung waktu kadaluarsa dari waktu dibuat (ISO string). */
export function paymentExpiresAt(createdAt: string): string {
  const created = new Date(createdAt).getTime();
  // Kalau created_at tidak valid, jangan pernah menghasilkan waktu lampau
  // yang membuat halaman langsung redirect tanpa bisa dibayar.
  const base = Number.isFinite(created) ? created : Date.now();
  return new Date(base + PAYMENT_WINDOW_MS).toISOString();
}

/** Cek apakah pembayaran sudah lewat jendela 5 menit. */
export function isPaymentExpired(expiresAt: string | null | undefined, now = Date.now()): boolean {
  if (!expiresAt) return false;
  const expiry = new Date(expiresAt).getTime();
  return Number.isFinite(expiry) && expiry <= now;
}
