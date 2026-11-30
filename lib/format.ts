/*
  ============================================================
  UTILITAS FORMAT — sumber tunggal tanpa ketergantungan seed.
  ============================================================
*/

/** Format angka ke mata uang Rupiah: 350000 -> "Rp 350.000". */
export const formatRupiah = (n: number) =>
  "Rp " + n.toLocaleString("id-ID");

/** Inisial nama (maks 2 kata): "Aditya Kurniawan" -> "AK". */
export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}
