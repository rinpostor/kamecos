import { createAdminClient } from "@/lib/supabase/admin";
import type { PromotionTransactionRow } from "@/app/transaksi/types";

type PromotionPurchaseRow = {
  id: number;
  kameko_id?: string;
  cosplayer_id?: string;
  duration_days: number;
  price_cents: number;
  status: PromotionTransactionRow["status"];
  payment_method: string | null;
  payment_ref: string | null;
  rejection_reason: string | null;
  started_at: string | null;
  ended_at: string | null;
  created_at: string;
  plan: { name: string | null } | { name: string | null }[] | null;
};

/**
 * Riwayat transaksi promosi. Kameko membaca promotion_purchases, cosplayer
 * membaca cosplayer_promotion_purchases; admin melihat keduanya.
 * Dibaca dengan service role setelah requireAuth, lalu difilter eksplisit
 * per pemilik supaya RLS yang hanya "baca sendiri" tidak melebar.
 */
export async function fetchPromotionTransactions(
  viewerId: string,
  role: string,
  viewerName: string | null,
): Promise<PromotionTransactionRow[]> {
  if (role !== "kameko" && role !== "cosplayer" && role !== "admin") return [];

  const admin = createAdminClient();
  const kamekoQuery = admin
    .from("promotion_purchases")
    .select("id, kameko_id, duration_days, price_cents, status, payment_method, payment_ref, rejection_reason, started_at, ended_at, created_at, plan:promotion_plans(name)")
    .order("created_at", { ascending: false })
    .limit(200);
  const cosplayerQuery = admin
    .from("cosplayer_promotion_purchases")
    .select("id, cosplayer_id, duration_days, price_cents, status, payment_method, payment_ref, rejection_reason, started_at, ended_at, created_at, plan:cosplayer_promotion_plans(name)")
    .order("created_at", { ascending: false })
    .limit(200);

  const [kamekoResult, cosplayerResult] = await Promise.all([
    role === "cosplayer" ? null : role === "kameko" ? kamekoQuery.eq("kameko_id", viewerId) : kamekoQuery,
    role === "kameko" ? null : role === "cosplayer" ? cosplayerQuery.eq("cosplayer_id", viewerId) : cosplayerQuery,
  ]);

  if (kamekoResult?.error) throw kamekoResult.error;
  if (cosplayerResult?.error) throw cosplayerResult.error;

  const rows: Array<{ kind: "kameko" | "cosplayer"; ownerId: string; raw: PromotionPurchaseRow }> = [];
  for (const raw of (kamekoResult?.data ?? []) as unknown as PromotionPurchaseRow[]) {
    rows.push({ kind: "kameko", ownerId: raw.kameko_id ?? viewerId, raw });
  }
  for (const raw of (cosplayerResult?.data ?? []) as unknown as PromotionPurchaseRow[]) {
    rows.push({ kind: "cosplayer", ownerId: raw.cosplayer_id ?? viewerId, raw });
  }

  const ownerIds = [...new Set(rows.map((row) => row.ownerId))];
  const names = new Map<string, { name: string; handle: string | null }>();
  if (role === "admin" && ownerIds.length > 0) {
    const { data: profiles, error: profilesError } = await admin
      .from("profiles")
      .select("id, full_name, handle")
      .in("id", ownerIds);
    if (profilesError) throw profilesError;
    for (const profile of profiles ?? []) {
      names.set(profile.id, { name: profile.full_name ?? "Pengguna", handle: profile.handle });
    }
  }

  const planName = (plan: PromotionPurchaseRow["plan"]) => {
    const value = Array.isArray(plan) ? plan[0] : plan;
    return value?.name ?? "Paket promosi";
  };

  return rows
    .map(({ kind, ownerId, raw }) => {
      const owner = names.get(ownerId);
      return {
        id: String(raw.id),
        kind,
        ownerName: owner?.name ?? viewerName ?? (kind === "kameko" ? "Kameko" : "Cosplayer"),
        ownerHandle: owner?.handle ?? null,
        planName: planName(raw.plan),
        durationDays: raw.duration_days,
        priceCents: raw.price_cents,
        status: raw.status,
        paymentMethod: raw.payment_method,
        paymentRef: raw.payment_ref,
        rejectionReason: raw.rejection_reason,
        startedAt: raw.started_at,
        endedAt: raw.ended_at,
        createdAt: raw.created_at,
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
