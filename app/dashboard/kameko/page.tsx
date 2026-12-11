import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { KamekoDashboard } from "@/components/dashboard/kameko/kameko-dashboard";
import { DashboardSkeleton } from "@/components/dashboard/kameko/dashboard-skeleton";
import { requireAuth } from "@/lib/auth/guards";
import { dashboardPathForRole } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { ownedAvatarUrl } from "@/lib/storage/avatar";
import { portfolioPathBelongsToOwner } from "@/lib/storage/ownership";
import { getReviewsForKameko, getGalleryByBooking } from "@/app/dashboard/kameko/actions";
import { getPromotionMetrics } from "@/lib/promotion";

import type {
  DashboardAvailability,
  DashboardBooking,
  DashboardData,
  DashboardPackage,
  DashboardPortfolio,
  DashboardWallet,
} from "./types";
import type { DashboardReviewType, DashboardGalleryType } from "./types";

export const metadata: Metadata = {
  title: "Dashboard Kameko",
  description: "Kelola booking, jadwal, portofolio, paket, saldo, dan profil fotografer di Kamecos.",
};

type Relation<T> = T | T[] | null;

type BookingRow = {
  id: string;
  status: string;
  payment_status: string | null;
  slot_date: string;
  start_time: string | null;
  end_time: string | null;
  brief: string | null;
  total_amount: number;
  kameko_payout: number | null;
  created_at: string;
  progress_note: string | null;
  package_id: string | null;
  cosplayer: Relation<{ full_name: string | null; handle: string | null }>;
  package: Relation<{ name: string | null; revisions: number | null }>;
};

function first<T>(relation: Relation<T>) {
  return Array.isArray(relation) ? (relation[0] ?? null) : relation;
}

type AvailabilityRow = {
  id: string;
  slot_date: string;
  start_time: string;
  end_time: string;
  is_booked: boolean;
  note: string | null;
};

type PortfolioRow = {
  id: string;
  title: string;
  image_url: string;
  genre: string;
  created_at: string;
};

type PackageRow = {
  id: string;
  name: string;
  price: number | null;
  description: string | null;
  features: string[] | null;
  duration_label: string | null;
  photo_count: number | null;
  edited_count: number | null;
  revisions: number | null;
};

type WalletRow = {
  id: string;
  booking_id: string | null;
  amount: number;
  txn_type: string;
  status: string;
  description: string | null;
  created_at: string;
};

async function KamekoDashboardContent() {
  await connection();
  const viewer = await requireAuth();
  if (viewer.role !== "kameko") redirect(dashboardPathForRole(viewer.role));

  const supabase = await createClient();
  const [profileResult, bookingsResult, availabilityResult, portfolioResult, packagesResult, walletResult, reviewsResult, galleryResult] =
    await Promise.all([
      // Kolom rekening hanya bisa dibaca pemilik lewat view privat; SELECT
      // langsung ke profiles untuk kolom itu sudah dicabut (RLS privacy).
      supabase
        .from("profile_private_view")
        .select("id, full_name, handle, avatar_url, city, bio, styles, is_verified, rating_avg, rating_count, bank_name, bank_account_number, bank_account_name")
        .eq("id", viewer.id)
        .maybeSingle(),
      supabase
        .from("bookings")
        .select(
          "id, status, payment_status, slot_date, start_time, end_time, brief, total_amount, kameko_payout, created_at, progress_note, package_id, cosplayer:profiles!bookings_cosplayer_id_fkey(full_name, handle), package:packages(name, revisions)",
        )
        .eq("kameko_id", viewer.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("availability")
        .select("id, slot_date, start_time, end_time, is_booked, note")
        .eq("kameko_id", viewer.id)
        .order("slot_date", { ascending: true })
        .order("start_time", { ascending: true }),
      supabase
        .from("portfolio_items")
        .select("id, title, image_url, genre, created_at")
        .eq("kameko_id", viewer.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("packages")
        .select("id, name, price, description, features, duration_label, photo_count, edited_count, revisions")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      supabase
        .from("wallet_transactions")
        .select("id, booking_id, amount, txn_type, status, description, created_at")
        .eq("kameko_id", viewer.id)
        .order("created_at", { ascending: false }),
      getReviewsForKameko(),
      getGalleryByBooking(),
    ]);

  const initialError =
    profileResult.error ||
    bookingsResult.error ||
    availabilityResult.error ||
    portfolioResult.error ||
    packagesResult.error ||
    walletResult.error ||
    reviewsResult.error ||
    galleryResult.error;
  if (initialError) throw initialError;
  if (!profileResult.data) throw new Error("Profil kameko tidak ditemukan.");

  const profile = profileResult.data as {
    id: string;
    full_name: string | null;
    handle: string | null;
    avatar_url: string | null;
    city: string | null;
    bio: string | null;
    styles: string[] | null;
    is_verified: boolean | null;
    rating_avg: number | null;
    rating_count: number | null;
    bank_name: string | null;
    bank_account_number: string | null;
    bank_account_name: string | null;
  };

  const bookings: DashboardBooking[] = (bookingsResult.data ?? []).map(
    (row: BookingRow) => ({
      id: row.id,
      status: row.status,
      payment_status: row.payment_status ?? null,
      slot_date: row.slot_date,
      start_time: row.start_time ?? null,
      end_time: row.end_time ?? null,
      brief: row.brief ?? null,
      total_amount: Number(row.total_amount),
      kameko_payout: row.kameko_payout ? Number(row.kameko_payout) : null,
      created_at: row.created_at,
      cosplayer_name: first(row.cosplayer)?.full_name ?? "Cosplayer",
      cosplayer_handle: first(row.cosplayer)?.handle ?? null,
      package_name: first(row.package)?.name ?? "Paket pemotretan",
      progress_note: row.progress_note ?? null,
      package_revisions: first(row.package)?.revisions ? Number(first(row.package)!.revisions) : null,
    }),
  );

  const availability: DashboardAvailability[] = (availabilityResult.data ?? []).map(
    (row: AvailabilityRow) => ({
      id: row.id,
      slot_date: row.slot_date,
      start_time: row.start_time,
      end_time: row.end_time,
      is_booked: Boolean(row.is_booked),
      note: row.note ?? null,
    }),
  );

  const portfolio: DashboardPortfolio[] = (portfolioResult.data ?? [])
    .filter((row: PortfolioRow) => portfolioPathBelongsToOwner(row.image_url, viewer.id))
    .map((row: PortfolioRow) => ({
      id: row.id,
      title: row.title,
      image_url: row.image_url,
      genre: row.genre,
      created_at: row.created_at,
    }),
  );

  const packages: DashboardPackage[] = (packagesResult.data ?? []).map(
    (row: PackageRow) => ({
      id: row.id,
      name: row.name,
      price: row.price ? Number(row.price) : null,
      description: row.description ?? null,
      features: Array.isArray(row.features) ? (row.features as string[]) : [],
      duration_label: row.duration_label ?? null,
      photo_count: row.photo_count ? Number(row.photo_count) : null,
      edited_count: row.edited_count ? Number(row.edited_count) : null,
      revisions: row.revisions ? Number(row.revisions) : null,
    }),
  );

  const wallet: DashboardWallet[] = (walletResult.data ?? []).map(
    (row: WalletRow) => ({
      id: row.id,
      booking_id: row.booking_id ?? null,
      amount: Number(row.amount),
      txn_type: row.txn_type,
      status: row.status,
      description: row.description ?? null,
      created_at: row.created_at,
    }),
  );

  const ulasan: DashboardReviewType[] = reviewsResult.reviews ?? [];
  const galeri: DashboardGalleryType[] = galleryResult.gallery ?? [];
  // Status "aktif" sudah dihitung di server (getPromotionMetrics), supaya
  // client tidak perlu Date.now() saat render (menghindari hydration mismatch).
  const promosi = await getPromotionMetrics(profile.id);

  const totalSaldo = wallet
    .filter((tx) => tx.status === "selesai")
    .reduce((sum, tx) => (tx.txn_type === "kredit" ? sum + tx.amount : sum - tx.amount), 0);

  const data: DashboardData = {
    profile: {
      id: profile.id,
      email: viewer.email,
      full_name: profile.full_name ?? viewer.full_name ?? "Kameko",
      handle: profile.handle ?? viewer.handle,
      city: profile.city ?? null,
      bio: profile.bio ?? null,
      styles: Array.isArray(profile.styles) ? (profile.styles as string[]) : [],
      avatar_url: ownedAvatarUrl(profile.avatar_url, profile.id),
      bank_name: profile.bank_name ?? null,
      bank_account_number: profile.bank_account_number ?? null,
      bank_account_name: profile.bank_account_name ?? null,
      is_verified: Boolean(profile.is_verified),
      rating: Number(profile.rating_avg ?? 0),
      review_count: Number(profile.rating_count ?? 0),
    },
    bookings,
    availability,
    portfolio,
    packages,
    wallet,
    ulasan,
    galeri,
    promosi,
    errors: {},
  };

  return <KamekoDashboard data={data} totalSaldo={totalSaldo} />;
}

export default function KamekoDashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <KamekoDashboardContent />
    </Suspense>
  );
}
