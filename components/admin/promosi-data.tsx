import { connection } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";
import { isPromotionActive } from "@/lib/promotion-shared";

import { getPromotionMetrics } from "@/lib/promotion";
import { PromosiPanel } from "./promosi-panel";

type DbKameko = {
  id: string;
  full_name: string | null;
  handle: string | null;
  city: string | null;
  is_verified: boolean;
  rating_avg: number | null;
  rating_count: number | null;
  promoted_until: string | null;
  promoted_since: string | null;
  promoted_scope: string | null;
  created_at: string;
};

type DbCosplayer = {
  id: string;
  full_name: string | null;
  handle: string | null;
  city: string | null;
  is_verified: boolean;
  cosplayer_promoted_until: string | null;
  cosplayer_promoted_since: string | null;
  cosplayer_promoted_scope: string | null;
  created_at: string;
};

function toActivePromosiList(rows: DbCosplayer[]) {
  const nowMs = Date.now();
  return rows.map((row) => {
    const until = row.cosplayer_promoted_until ?? null;
    return {
      id: row.id,
      full_name: row.full_name ?? "Tanpa nama",
      handle: row.handle ?? "-",
      city: row.city ?? "-",
      is_verified: Boolean(row.is_verified),
      promoted_until: until,
      promoted_since: row.cosplayer_promoted_since ?? null,
      promoted_scope: row.cosplayer_promoted_scope ?? "home",
      isActive: isPromotionActive(until, nowMs),
    };
  });
}

export default async function PromosiDataPanel() {
  await connection();
  const admin = createAdminClient();
  const [kamekoRes, cosplayerRes] = await Promise.all([
    admin
      .from("profiles")
      .select(
        "id, full_name, handle, city, is_verified, rating_avg, rating_count, promoted_until, promoted_since, promoted_scope, created_at",
      )
      .eq("role", "kameko")
      .order("created_at", { ascending: false }),
    admin
      .from("profiles")
      .select(
        "id, full_name, handle, city, is_verified, cosplayer_promoted_until, cosplayer_promoted_since, cosplayer_promoted_scope, created_at",
      )
      .eq("role", "cosplayer")
      .order("created_at", { ascending: false }),
  ]);

  const kamekoError = kamekoRes.error;
  const cosplayerError = cosplayerRes.error;

  const rows = (kamekoRes.data ?? []) as DbKameko[];
  const kamekos = await Promise.all(
    rows.map(async (row) => {
      const metrics = await getPromotionMetrics(row.id, 30);
      return {
        id: row.id,
        full_name: row.full_name ?? "Tanpa nama",
        handle: row.handle ?? "-",
        city: row.city ?? "-",
        is_verified: Boolean(row.is_verified),
        rating_avg: Number(row.rating_avg ?? 0),
        rating_count: Number(row.rating_count ?? 0),
        promoted_until: row.promoted_until ?? null,
        promoted_since: row.promoted_since ?? null,
        promoted_scope: row.promoted_scope ?? "discovery",
        created_at: row.created_at,
        metrics,
        isActive: metrics.active,
      };
    }),
  );

  const cosplayers = toActivePromosiList((cosplayerRes.data ?? []) as DbCosplayer[]);

  return (
    <PromosiPanel
      kamekos={kamekos}
      cosplayers={cosplayers}
      error={
        kamekoError || cosplayerError
          ? "Sebagian data promosi gagal dimuat. Coba lagi sebentar."
          : null
      }
    />
  );
}