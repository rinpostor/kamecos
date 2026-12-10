import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { MAX_PROMOTED_SLOTS, isPromotionActive, type PromotedMetrics } from "@/lib/promotion-shared";
import { ownedAvatarUrl } from "@/lib/storage/avatar";
export { clickThroughRate } from "@/lib/promotion-shared";
export type { PromotedMetrics } from "@/lib/promotion-shared";

/**
 * Promoted Placement (penempatan berbayar).
 *
 * Aturan yang dijaga modul ini:
 *  - Yang dijual adalah visibilitas, bukan harga (paket tetap seragam, REQ-031).
 *  - Urutan organik TIDAK diubah: pemanggil hanya mengecualikan kameko yang
 *    dipromosikan dari grid organik lalu merendernya di slot berlabel.
 *  - Aktif hanya jika disetujui admin, belum kedaluwarsa, dan lolos gerbang
 *    kualitas (ditegakkan oleh DB function `kameko_promotion_eligible`).
 *  - Impresi/klik/booking dicatat untuk atribusi ROI.
 */

export type PromotionEventType =
  | "impression"
  | "profile_click"
  | "booking_started"
  | "booking_paid";

export type PromotedKameko = {
  id: string;
  name: string;
  handle: string | null;
  city: string | null;
  bio: string | null;
  avatarUrl: string | null;
  rating: number;
  reviewCount: number;
  styles: string[];
  verified: boolean;
  promotedUntil: string | null;
  placement: string;
};

type ProfileRow = {
  id: string;
  full_name: string | null;
  handle: string | null;
  city: string | null;
  bio: string | null;
  avatar_url: string | null;
  rating_avg: number | null;
  rating_count: number | null;
  styles: string[] | null;
  is_verified: boolean | null;
  promoted_until: string | null;
  promoted_scope: string | null;
};

/**
 * Kameko yang saat ini benar-benar berhak tampil di slot berlabel.
 * Dibaca dengan service role karena status promosi bukan data publik yang
 * boleh dipalsukan klien; hasilnya hanya field tampilan.
 */
export async function getPromotedKameko(
  placement: "discovery" | "home" | "profile" = "discovery",
  excludeIds: string[] = []
): Promise<PromotedKameko[]> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("profiles")
      .select(
        "id, full_name, handle, city, bio, avatar_url, rating_avg, rating_count, styles, is_verified, promoted_until, promoted_scope"
      )
      .eq("role", "kameko")
      .not("promoted_until", "is", null)
      .gt("promoted_until", new Date().toISOString())
      .in("promoted_scope", [placement, "discovery"])
      .order("promoted_until", { ascending: true })
      .limit(MAX_PROMOTED_SLOTS + excludeIds.length);

    if (error || !data || data.length === 0) return [];

    const rows = (data as ProfileRow[]).filter((row) => !excludeIds.includes(row.id));
    if (rows.length === 0) return [];

    // Gerbang kualitas ditegakkan di DB — bukan di komponen UI.
    const checks = await Promise.all(
      rows.map((row) => admin.rpc("kameko_promotion_eligible", { profile_id: row.id }))
    );

    const eligible: PromotedKameko[] = [];
    rows.forEach((row, index) => {
      if (checks[index]?.error) return;
      if (checks[index]?.data !== true) return;
      eligible.push({
        id: row.id,
        name: row.full_name ?? "Fotografer",
        handle: row.handle,
        city: row.city,
        bio: row.bio,
        avatarUrl: ownedAvatarUrl(row.avatar_url, row.id),
        rating: Number(row.rating_avg ?? 0),
        reviewCount: Number(row.rating_count ?? 0),
        styles: Array.isArray(row.styles) ? row.styles : [],
        verified: Boolean(row.is_verified),
        promotedUntil: row.promoted_until,
        placement: row.promoted_scope ?? placement,
      });
    });
    return eligible.slice(0, MAX_PROMOTED_SLOTS);
  } catch {
    // Halaman publik tidak boleh gagal hanya karena promosi bermasalah.
    return [];
  }
}

async function record(
  kamekoId: string,
  eventType: PromotionEventType,
  options: { placement?: string; bookingId?: string | null } = {}
) {
  if (!kamekoId) return;
  try {
    const admin = createAdminClient();

    // Event dari browser (impresi/klik) bisa dipalsukan bebas: endpoint-nya
    // terbuka untuk anon. Jadi sebelum dicatat, pastikan kameko-nya memang
    // sedang dalam masa promosi - kalau tidak, angka ROI bisa digelembungkan
    // dengan satu request POST.
    if (eventType === "impression" || eventType === "profile_click") {
      const { data: profile } = await admin
        .from("profiles")
        .select("promoted_until")
        .eq("id", kamekoId)
        .maybeSingle();
      const until = profile?.promoted_until ?? null;
      if (!until || new Date(until).getTime() <= Date.now()) return;
    }

    const { error } = await admin.from("promotion_events").insert({
      kameko_id: kamekoId,
      event_type: eventType,
      placement: options.placement ?? "discovery",
      booking_id: options.bookingId ?? null,
    });
    // booking_paid unik per booking: duplikat berarti sudah tercatat.
    if (error && error.code !== "23505") {
      console.error("[promotion] gagal mencatat event:", error.message);
    }
  } catch (e) {
    console.error("[promotion] gagal mencatat event:", e);
  }
}

/** Fachada sederhana untuk server action / RSC. */
export const recordPromotionEvent = record;

function startOf(daysAgo: number) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

/**
 * Ringkasan atribusi untuk dashboard kameko.
 * RLS `promotion_events_read_own` menjamin tidak bisa membaca milik orang lain,
 * dan pemanggil wajib lolos `requireKameko()`.
 */
export async function getPromotionMetrics(
  kamekoId: string,
  days = 30
): Promise<PromotedMetrics> {
  const empty: PromotedMetrics = {
    impressions: 0,
    profileClicks: 0,
    bookingsStarted: 0,
    bookingsPaid: 0,
    days,
    activeUntil: null,
    active: false,
  };
  try {
    const admin = createAdminClient();
    const [events, profile] = await Promise.all([
      admin
        .from("promotion_events")
        .select("event_type")
        .eq("kameko_id", kamekoId)
        .gte("occurred_on", startOf(days - 1))
        .limit(20000),
      admin.from("profiles").select("promoted_until").eq("id", kamekoId).maybeSingle(),
    ]);

    if (events.error) return empty;

    const counts = { impression: 0, profile_click: 0, booking_started: 0, booking_paid: 0 };
    for (const row of events.data ?? []) {
      const key = row.event_type as keyof typeof counts;
      if (key in counts) counts[key] += 1;
    }

    const activeUntil = profile.data?.promoted_until ?? null;

    return {
      impressions: counts.impression,
      profileClicks: counts.profile_click,
      bookingsStarted: counts.booking_started,
      bookingsPaid: counts.booking_paid,
      days,
      activeUntil,
      active: isPromotionActive(activeUntil, Date.now()),
    };
  } catch {
    return empty;
  }
}

