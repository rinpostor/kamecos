/**
 * Bagian Promoted Placement yang aman dipakai di client component.
 * TIDAK boleh mengimpor supabase/server-only.
 */

export type PromotedMetrics = {
  impressions: number;
  profileClicks: number;
  bookingsStarted: number;
  bookingsPaid: number;
  days: number;
  activeUntil: string | null;
  /**
   * Apakah masa promosi masih berjalan. Dihitung di server (waktu request):
   * client tidak boleh memanggil Date.now() saat render karena nilai SSR dan
   * hidrasi bisa berbeda -> hydration mismatch.
   */
  active: boolean;
};

/** Ambang gerbang kualitas — harus sama dengan 0013_promoted_placement.sql.
 * Rating requirement DIHAPUS (skripsi). Hanya verified + portfolio + no disputes. */
export const PROMOTION_MIN_RATING = 0;
export const PROMOTION_MIN_REVIEWS = 0;

/** Jumlah maksimum slot berlabel per halaman (melindungi organik). */
export const MAX_PROMOTED_SLOTS = 1;

/** Persentase klik dari impresi (0 kalau belum ada impresi). */
export function clickThroughRate(metrics: PromotedMetrics): number {
  if (!metrics.impressions) return 0;
  return (metrics.profileClicks / metrics.impressions) * 100;
}

/** Apakah masa promosi masih berjalan pada waktu `nowMs`. */
export function isPromotionActive(untilIso: string | null, nowMs: number): boolean {
  if (!untilIso) return false;
  const t = new Date(untilIso).getTime();
  return Number.isFinite(t) && t > nowMs;
}
