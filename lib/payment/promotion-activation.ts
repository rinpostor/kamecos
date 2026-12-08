import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Aktivasi promosi = update pembelian + update profil. Dua-duanya harus satu
 * transaksi: kalau hanya pembelian yang ter-update, pengguna sudah bayar tapi
 * promosinya tidak pernah aktif dan verifikasi ulang dulu dianggap sukses.
 *
 * Utamanya lewat RPC atomik `activate_promotion_purchase` /
 * `activate_cosplayer_promotion_purchase`. Bila migrasi belum diterapkan,
 * jalur cadangan tetap memakai `ended_at` yang tersimpan (bukan now()) dan
 * TIDAK mengembalikan sukses sebelum profil terbukti ter-update, sehingga
 * pemanggilan ulang merekonsiliasi state yang setengah jadi.
 */

type ActivationResult =
  | { ok: true; alreadyActive: boolean; message: string }
  | { ok: false; message: string };

type PurchaseKind = "kameko" | "cosplayer";

type PurchaseConfig = {
  table: string;
  ownerColumn: string;
  profileColumns: { until: string; since: string; scope: string; scopeValue: string };
  rpc: string;
};

const CONFIG: Record<PurchaseKind, PurchaseConfig> = {
  kameko: {
    table: "promotion_purchases",
    ownerColumn: "kameko_id",
    profileColumns: { until: "promoted_until", since: "promoted_since", scope: "promoted_scope", scopeValue: "discovery" },
    rpc: "activate_promotion_purchase",
  },
  cosplayer: {
    table: "cosplayer_promotion_purchases",
    ownerColumn: "cosplayer_id",
    profileColumns: {
      until: "cosplayer_promoted_until",
      since: "cosplayer_promoted_since",
      scope: "cosplayer_promoted_scope",
      scopeValue: "home",
    },
    rpc: "activate_cosplayer_promotion_purchase",
  },
};

const SUCCESS_MESSAGE: Record<PurchaseKind, (days: number) => string> = {
  kameko: (days) => `Pembayaran promosi diverifikasi. Promosi aktif selama ${days} hari.`,
  cosplayer: (days) => `Pembayaran promosi cosplayer diverifikasi. Promosi aktif selama ${days} hari.`,
};

function isMissingFunction(code: string | undefined): boolean {
  return code === "42883" || code === "PGRST202";
}

/** Jalur cadangan tanpa RPC: idempoten karena ended_at disimpan sekali. */
async function activateWithoutRpc(kind: PurchaseKind, purchaseId: string): Promise<ActivationResult> {
  const cfg = CONFIG[kind];
  const admin = createAdminClient();

  const { data: purchase, error: purchaseError } = await admin
    .from(cfg.table)
    .select("*")
    .eq("id", Number(purchaseId))
    .maybeSingle();

  if (purchaseError) {
    console.error(`[promotion] Gagal membaca purchase ${purchaseId}:`, purchaseError);
    return { ok: false, message: "Gagal membaca data pembelian." };
  }
  if (!purchase) return { ok: false, message: "Data pembelian tidak ditemukan." };
  if (purchase.status === "refunded") {
    return { ok: false, message: "Pembelian ini sudah dikembalikan dananya." };
  }

  // ended_at dihitung sekali lalu dipakai ulang agar panggilan ulang tidak
  // memperpanjang promosi dan bisa dipakai untuk merekonsiliasi.
  const startedAt = purchase.started_at ?? new Date().toISOString();
  const endedAt =
    purchase.ended_at ??
    new Date(Date.now() + Number(purchase.duration_days) * 24 * 60 * 60 * 1000).toISOString();

  const { error: purchaseUpdateError } = await admin
    .from(cfg.table)
    .update({ status: "paid", started_at: startedAt, ended_at: endedAt })
    .eq("id", purchase.id);

  if (purchaseUpdateError) {
    console.error(`[promotion] Gagal update purchase ${purchaseId}:`, purchaseUpdateError);
    return { ok: false, message: "Gagal memperbarui status pembelian." };
  }

  const ownerId = (purchase as Record<string, unknown>)[cfg.ownerColumn];
  if (typeof ownerId !== "string" || !ownerId) {
    return { ok: false, message: "Data pembelian tidak memiliki pemilik yang valid." };
  }

  const { data: profile, error: profileReadError } = await admin
    .from("profiles")
    .select(cfg.profileColumns.until)
    .eq("id", ownerId)
    .maybeSingle();

  if (profileReadError || !profile) {
    console.error(`[promotion] Gagal membaca profil ${ownerId}:`, profileReadError);
    return { ok: false, message: "Gagal membaca profil pemilik promosi." };
  }

  const { error: profileUpdateError } = await admin
    .from("profiles")
    .update({
      [cfg.profileColumns.until]: endedAt,
      [cfg.profileColumns.since]: startedAt,
      [cfg.profileColumns.scope]: cfg.profileColumns.scopeValue,
    })
    .eq("id", ownerId);

  if (profileUpdateError) {
    console.error(`[promotion] Gagal mengaktifkan promosi di profil ${ownerId}:`, profileUpdateError);
    return { ok: false, message: "Gagal mengaktifkan promosi di profil. Coba verifikasi ulang." };
  }

  return {
    ok: true,
    alreadyActive: false,
    message: SUCCESS_MESSAGE[kind](Number(purchase.duration_days)),
  };
}

/**
 * Verifikasi pembayaran promosi sekaligus mengaktifkannya. Aman dipanggil
 * berulang: sukses hanya dilaporkan setelah status pembelian DAN profil sudah
 * benar-benar ter-update.
 */
export async function activatePromotionPurchase(
  kind: PurchaseKind,
  purchaseId: string
): Promise<ActivationResult> {
  if (!/^\d+$/.test(purchaseId)) {
    return { ok: false, message: "ID pembelian tidak valid." };
  }

  const cfg = CONFIG[kind];
  const admin = createAdminClient();

  const { data, error } = await admin.rpc(cfg.rpc, { p_purchase_id: Number(purchaseId) });

  if (error) {
    if (isMissingFunction(error.code)) {
      console.warn(`[promotion] RPC ${cfg.rpc} belum ada, memakai jalur cadangan.`);
      return activateWithoutRpc(kind, purchaseId);
    }
    if (error.message.includes("PURCHASE_TIDAK_DITEMUKAN")) {
      return { ok: false, message: "Data pembelian tidak ditemukan." };
    }
    if (error.message.includes("PURCHASE_DIKEMBALIKAN")) {
      return { ok: false, message: "Pembelian ini sudah dikembalikan dananya." };
    }
    if (error.message.includes("PROFIL_TIDAK_DITEMUKAN")) {
      return { ok: false, message: "Profil pemilik promosi tidak ditemukan." };
    }
    console.error(`[promotion] RPC ${cfg.rpc} gagal untuk ${purchaseId}:`, error);
    return { ok: false, message: "Gagal mengaktifkan promosi. Coba lagi." };
  }

  const result = (data ?? {}) as { already_active?: boolean };
  const { data: purchase } = await admin
    .from(cfg.table)
    .select("duration_days")
    .eq("id", Number(purchaseId))
    .maybeSingle();

  if (result.already_active) {
    return {
      ok: true,
      alreadyActive: true,
      message: "Pembayaran sudah diverifikasi sebelumnya.",
    };
  }

  return {
    ok: true,
    alreadyActive: false,
    message: SUCCESS_MESSAGE[kind](Number(purchase?.duration_days ?? 0)),
  };
}
