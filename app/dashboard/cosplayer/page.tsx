import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { CosplayerDashboard } from "@/components/dashboard/cosplayer/cosplayer-dashboard";
import { DashboardSkeleton } from "@/components/dashboard/cosplayer/dashboard-skeleton";
import { requireAuth } from "@/lib/auth/guards";
import { dashboardPathForRole } from "@/lib/auth/roles";
import type {
  CosplayerDashboardBooking,
  CosplayerDashboardPayment,
  CosplayerDashboardReview,
  CosplayerDashboardGalleryItem,
  CosplayerDashboardPortfolioItem,
} from "@/lib/cosplayer-dashboard";
import { createClient } from "@/lib/supabase/server";
import { ownedAvatarUrl } from "@/lib/storage/avatar";
import { portfolioPathBelongsToOwner } from "@/lib/storage/ownership";
import { getGalleryWithSignedUrls } from "@/lib/storage/gallery";

export const metadata: Metadata = {
  title: "Dashboard Cosplayer",
  description: "Kelola booking, pembayaran, profil, dan ulasan cosplayer di Kamecos.",
};

type Relation<T> = T | T[] | null;

type KamekoRelation = {
  full_name: string | null;
  handle: string | null;
};

type ProfileRow = {
  id: string;
  full_name: string | null;
  handle: string | null;
  avatar_url: string | null;
  city: string | null;
  bio: string | null;
};

type BookingRow = {
  id: string;
  kameko_id: string;
  slot_date: string;
  start_time: string | null;
  end_time: string | null;
  total_amount: number;
  status: string;
  created_at: string;
  kameko: Relation<KamekoRelation>;
  package: Relation<{ name: string | null }>;
};

type PaymentRow = {
  id: string;
  booking_id: string;
  payment_type: string;
  amount: number;
  status: string;
  gateway: string | null;
  gateway_ref: string | null;
  created_at: string;
};

type ReviewRow = {
  id: string;
  booking_id: string;
  kameko_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  kameko: Relation<KamekoRelation>;
  booking: Relation<{ slot_date: string | null }>;
};

function first<T>(relation: Relation<T>) {
  return Array.isArray(relation) ? (relation[0] ?? null) : relation;
}

async function CosplayerDashboardContent() {
  await connection();
  const viewer = await requireAuth();
  if (viewer.role !== "cosplayer") redirect(dashboardPathForRole(viewer.role));

  const supabase = await createClient();
  const [profileResult, bookingsResult, reviewsResult] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, handle, avatar_url, city, bio")
      .eq("id", viewer.id)
      .maybeSingle(),
    supabase
      .from("bookings")
      .select(
        `id, kameko_id, slot_date, start_time, end_time, total_amount, status, created_at,
         kameko:profiles!bookings_kameko_id_fkey(full_name, handle),
         package:packages(name)`,
      )
      .eq("cosplayer_id", viewer.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("reviews")
      .select(
        `id, booking_id, kameko_id, rating, comment, created_at,
         kameko:profiles!reviews_kameko_id_fkey(full_name, handle),
         booking:bookings!reviews_booking_id_fkey(slot_date)`,
      )
      .eq("reviewer_id", viewer.id)
      .order("created_at", { ascending: false }),
  ]);

  const initialError = profileResult.error ?? bookingsResult.error ?? reviewsResult.error;
  if (initialError) throw initialError;
  if (!profileResult.data) throw new Error("Profil cosplayer tidak ditemukan.");

  const profile = profileResult.data as ProfileRow;
  const bookingRows = (bookingsResult.data ?? []) as unknown as BookingRow[];
  const reviewRows = (reviewsResult.data ?? []) as unknown as ReviewRow[];

  const bookings: CosplayerDashboardBooking[] = bookingRows.map((row) => {
    const kameko = first(row.kameko);
    return {
      id: row.id,
      kameko_id: row.kameko_id,
      kameko_name: kameko?.full_name ?? "Kameko",
      kameko_handle: kameko?.handle ?? null,
      package_name: first(row.package)?.name ?? "Paket pemotretan",
      slot_date: row.slot_date,
      start_time: row.start_time,
      end_time: row.end_time,
      total_amount: Number(row.total_amount),
      status: row.status,
      created_at: row.created_at,
    };
  });

  const bookingIds = bookings.map((booking) => booking.id);
  let payments: CosplayerDashboardPayment[] = [];
  if (bookingIds.length > 0) {
    const paymentsResult = await supabase
      .from("payments")
      .select("id, booking_id, payment_type, amount, status, gateway, gateway_ref, created_at")
      .in("booking_id", bookingIds)
      .order("created_at", { ascending: false });

    if (paymentsResult.error) throw paymentsResult.error;
    payments = ((paymentsResult.data ?? []) as unknown as PaymentRow[]).map((row) => ({
      ...row,
      amount: Number(row.amount),
    }));
  }

  const reviews: CosplayerDashboardReview[] = reviewRows.map((row) => {
    const kameko = first(row.kameko);
    const reply = (row as Record<string, unknown>).reply as string | null | undefined;
    const repliedAt = (row as Record<string, unknown>).replied_at as string | null | undefined;
    return {
      id: row.id,
      booking_id: row.booking_id,
      kameko_id: row.kameko_id,
      kameko_name: kameko?.full_name ?? "Kameko",
      kameko_handle: kameko?.handle ?? null,
      slot_date: first(row.booking)?.slot_date ?? null,
      rating: row.rating,
      comment: row.comment,
      created_at: row.created_at,
      reply: reply ?? null,
      replied_at: repliedAt ?? null,
    };
  });

  // Fetch gallery items with signed URLs for completed bookings (for Galeri Hasil tab)
  const completedBookingIds = bookings
    .filter((b) => b.status === "selesai")
    .map((b) => b.id);

  const galleryItemsMap: Map<string, CosplayerDashboardGalleryItem[]> = new Map();
  if (completedBookingIds.length > 0) {
    for (const bookingId of completedBookingIds) {
      const galleryItems = await getGalleryWithSignedUrls(bookingId);
      if (galleryItems) {
        const list = galleryItemsMap.get(bookingId) ?? [];
        for (const item of galleryItems) {
          list.push({
            id: item.id,
            booking_id: item.booking_id,
            image_url: item.image_url,
            signed_url: item.signed_url,
            is_edited: item.is_edited,
            created_at: item.created_at,
          });
        }
        galleryItemsMap.set(bookingId, list);
      }
    }
  }

  // Fetch progress notes for all bookings
  const progressNotesMap: Map<string, string | null> = new Map();
  if (bookingIds.length > 0) {
    const progressResult = await supabase
      .from("bookings")
      .select("id, progress_note")
      .in("id", bookingIds);

    if (!progressResult.error && progressResult.data) {
      for (const item of progressResult.data) {
        progressNotesMap.set(item.id, item.progress_note ?? null);
      }
    }
  }

  // Fetch portfolio items for cosplayer
  let portfolioRows: Array<Record<string, unknown>> = [];
  const pinnedResult = await supabase
    .from("cosplayer_portfolio_items")
    .select("id, title, image_url, character_name, created_at, is_pinned")
    .eq("cosplayer_id", viewer.id)
    .order("is_pinned", { ascending: false })
    .order("created_at", { ascending: false });

  if (pinnedResult.error) {
    // Migrasi sematan belum diterapkan: pakai kolom lama.
    const plainResult = await supabase
      .from("cosplayer_portfolio_items")
      .select("id, title, image_url, character_name, created_at")
      .eq("cosplayer_id", viewer.id)
      .order("created_at", { ascending: false });
    portfolioRows = (plainResult.data ?? []) as Array<Record<string, unknown>>;
  } else {
    portfolioRows = (pinnedResult.data ?? []) as Array<Record<string, unknown>>;
  }

  const portfolio: CosplayerDashboardPortfolioItem[] = portfolioRows
    .filter((row) => portfolioPathBelongsToOwner(String(row.image_url ?? ""), viewer.id))
    .map((row) => ({
    id: String(row.id),
    title: String(row.title),
    image_url: String(row.image_url),
    character_name: row.character_name ? String(row.character_name) : null,
    created_at: String(row.created_at),
    is_pinned: Boolean(row.is_pinned),
  }));

  return (
    <CosplayerDashboard
      profile={{
        id: profile.id,
        email: viewer.email,
        full_name: profile.full_name ?? viewer.full_name ?? "Cosplayer",
        handle: profile.handle ?? viewer.handle,
        avatar_url: ownedAvatarUrl(profile.avatar_url, profile.id),
        city: profile.city,
        bio: profile.bio,
      }}
      bookings={bookings}
      payments={payments}
      reviews={reviews}
      galleryItemsMap={galleryItemsMap}
      progressNotesMap={progressNotesMap}
      portfolio={portfolio}
    />
  );
}

export default function CosplayerDashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <CosplayerDashboardContent />
    </Suspense>
  );
}
