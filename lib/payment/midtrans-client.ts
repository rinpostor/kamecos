/**
 * Konfigurasi Midtrans yang aman untuk diakses dari Client Component (browser).
 * Tidak memuat "server-only" dan TIDAK membaca MIDTRANS_SERVER_KEY (rahasia).
 *
 * Variabel yang dibaca (semua NEXT_PUBLIC_*, aman di browser):
 *   NEXT_PUBLIC_MIDTRANS_CLIENT_KEY  = Client Key Midtrans (untuk snap.js)
 *   NEXT_PUBLIC_MIDTRANS_IS_PRODUCTION = "true" bila pakai produksi (default sandbox/false)
 */

/** True bila Midtrans siap dipakai di sisi client (client key tersedia). */
export function isMidtransConfiguredClient(): boolean {
  return !!process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY;
}

/** URL snap.js Midtrans (sandbox default, produksi bila diatur). */
export function getMidtransSnapJsUrlClient(): string {
  const isProduction = String(
    process.env.NEXT_PUBLIC_MIDTRANS_IS_PRODUCTION || ""
  ).toLowerCase() === "true";
  return isProduction
    ? "https://app.midtrans.com/snap/snap.js"
    : "https://app.sandbox.midtrans.com/snap/snap.js";
}
