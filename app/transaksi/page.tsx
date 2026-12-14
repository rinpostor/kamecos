import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import * as React from "react";
import { redirect } from "next/navigation";

import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";

import { requireAuth } from "@/lib/auth/guards";
import { dashboardPathForRole } from "@/lib/auth/roles";
import { createClient, type SupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { AdminTransactionsTab, CosplayerPaymentsTab, KamekoWalletTab, PromotionHistoryTab } from "@/components/transaksi/transaksi-tabs";
import type {
  AdminPaymentRow,
  AdminWalletRow,
  CosplayerPaymentRow,
  KamekoWalletRow,
  PromotionTransactionRow,
} from "@/app/transaksi/types";
import { Users } from "lucide-react";

export const metadata: Metadata = {
  title: "Riwayat Transaksi | Kamecos",
  description: "Lihat riwayat pembayaran, payout, dan semua transaksi di Kamecos.",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function singleValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

async function TransaksiPageContent({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const viewer = await requireAuth();

  const supabase = await createClient();

  // Fetch profile
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role, full_name, handle, avatar_url, city, bio")
    .eq("id", viewer.id)
    .maybeSingle();

  if (!profile) {
    redirect(dashboardPathForRole(viewer.role));
  }

  // Determine active tab based on role and URL
  const query = await searchParams;
  const requestedTab = singleValue(query.tab);
  const activeTab = getDefaultTab(profile.role, requestedTab);

  // Fetch data based on tabs needed
  const [cosplayerPayments, kamekoWalletTxns, allPayments, allWalletTxns, promotionTransactions] = await Promise.all([
    fetchCosplayerPayments(supabase, viewer.id),
    fetchKamekoWalletTransactions(supabase, viewer.id),
    activeTab === "admin" || profile.role === "admin" ? fetchAllPayments(supabase) : Promise.resolve([]),
    activeTab === "admin" || profile.role === "admin" ? fetchAllWalletTransactions(supabase) : Promise.resolve([]),
    fetchPromotionTransactions(viewer.id, profile.role, profile.full_name),
  ]);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between mb-8">
        <div>
          <p className="text-sm font-medium text-muted-foreground">Keuangan & Transaksi</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Riwayat Transaksi</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {getTabDescription(activeTab, profile.role)}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <div className="hidden text-right sm:block">
            <p className="max-w-52 truncate text-sm font-medium">{profile.full_name ?? "User"}</p>
            <p className="max-w-52 truncate text-xs text-muted-foreground capitalize">{profile.role}</p>
          </div>
        </div>
      </header>

      <Tabs defaultValue={activeTab} className="w-full">
        <TabsList aria-label="Tab transaksi">
          {profile.role === "cosplayer" && (
            <TabsTrigger value="cosplayer">Pembayaran Booking</TabsTrigger>
          )}
          {profile.role === "kameko" && (
            <TabsTrigger value="kameko">Payout & Saldo</TabsTrigger>
          )}
          {(profile.role === "kameko" || profile.role === "cosplayer" || profile.role === "admin") && (
            <TabsTrigger value="promosi">Promosi</TabsTrigger>
          )}
          {profile.role === "admin" && (
            <>
              <TabsTrigger value="cosplayer">Semua Pembayaran</TabsTrigger>
              <TabsTrigger value="kameko">Semua Payout</TabsTrigger>
              <TabsTrigger value="admin">Semua Transaksi</TabsTrigger>
            </>
          )}
          {(profile.role === "cosplayer" || profile.role === "kameko") && profile.role !== "admin" && (
            <TabsTrigger value="admin" disabled className="opacity-50 cursor-not-allowed">
              Admin
            </TabsTrigger>
          )}
        </TabsList>

        {/* Cosplayer Tab */}
        <TabsContent value="cosplayer">
          {profile.role === "cosplayer" || profile.role === "admin" ? (
            <CosplayerPaymentsTab
              payments={cosplayerPayments}
              isAdmin={profile.role === "admin"}
              allPayments={allPayments}
            />
          ) : (
            <AccessDeniedCard />
          )}
        </TabsContent>

        {/* Kameko Tab */}
        <TabsContent value="kameko">
          {profile.role === "kameko" || profile.role === "admin" ? (
            <KamekoWalletTab
              walletTxns={kamekoWalletTxns}
              isAdmin={profile.role === "admin"}
              allWalletTxns={allWalletTxns}
            />
          ) : (
            <AccessDeniedCard />
          )}
        </TabsContent>

        {/* Promotion Tab */}
        <TabsContent value="promosi">
          {profile.role === "kameko" || profile.role === "cosplayer" || profile.role === "admin" ? (
            <PromotionHistoryTab
              rows={promotionTransactions}
              isAdmin={profile.role === "admin"}
            />
          ) : (
            <AccessDeniedCard />
          )}
        </TabsContent>

        {/* Admin Tab */}
        <TabsContent value="admin">
          {profile.role === "admin" ? (
            <AdminTransactionsTab
              allPayments={allPayments}
              allWalletTxns={allWalletTxns}
            />
          ) : (
            <AccessDeniedCard />
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function getDefaultTab(role: string, requestedTab?: string): string {
  const validTabs: Record<string, string[]> = {
    cosplayer: ["cosplayer", "promosi"],
    kameko: ["kameko", "promosi"],
    admin: ["cosplayer", "kameko", "admin", "promosi"],
  };
  const tabs = validTabs[role] ?? ["cosplayer"];
  if (requestedTab && tabs.includes(requestedTab)) return requestedTab;
  return tabs[0];
}

function getTabDescription(tab: string, role: string): string {
  if (role === "admin") {
    switch (tab) {
      case "cosplayer": return "Kelola dan lihat semua pembayaran booking dari seluruh cosplayer.";
      case "kameko": return "Kelola dan lihat semua payout fotografer (kameko).";
      case "admin": return "Lihat dan filter semua transaksi (pembayaran & payout) dalam satu tampilan.";
      case "promosi": return "Riwayat transaksi promosi kameko dan cosplayer, termasuk paket, nominal, dan status verifikasi.";
    }
  }
  switch (tab) {
    case "cosplayer": return "Riwayat pembayaran booking Anda, status, nominal, metode, dan tanggal.";
    case "kameko": return "Riwayat payout masuk ke wallet, total saldo tersedia untuk dicairkan.";
    case "promosi": return "Riwayat pembelian paket promosi Anda: paket, nominal, status pembayaran, dan masa aktif.";
    default: return "Riwayat transaksi Anda.";
  }
}

// ============================================================
// TYPE HELPERS
// ============================================================

type KamekoProfile = { full_name: string | null; handle: string | null } | null;
type CosplayerProfile = { full_name: string | null; handle: string | null } | null;
type PackageInfo = { name: string | null } | null;

type BookingWithRelations = {
  id: string;
  kameko_id: string;
  package_id: string;
  slot_date: string;
  start_time: string | null;
  end_time: string | null;
  total_amount: number;
  service_fee: number;
  status: string;
  created_at: string;
  kameko: KamekoProfile;
  package: PackageInfo;
};

type AdminBookingWithRelations = BookingWithRelations & {
  cosplayer_id: string;
  cosplayer: CosplayerProfile;
};

type AdminPaymentWithRelations = {
  id: string;
  booking_id: string;
  payment_type: "full" | "refund";
  amount: number;
  status: "menunggu" | "dibayar" | "dikembalikan";
  gateway: string | null;
  gateway_ref: string | null;
  created_at: string;
  booking: AdminBookingWithRelations | null;
};

type WalletTxnWithRelations = {
  id: string;
  booking_id: string | null;
  amount: number;
  txn_type: "kredit" | "debit";
  status: string;
  description: string | null;
  created_at: string;
  booking: {
    id: string;
    slot_date: string;
    cosplayer_id: string;
    kameko_id: string;
    total_amount: number;
    cosplayer: CosplayerProfile;
  } | null;
};

type AdminWalletTxnWithRelations = {
  id: string;
  kameko_id: string;
  booking_id: string | null;
  amount: number;
  txn_type: "kredit" | "debit";
  status: string;
  description: string | null;
  created_at: string;
  kameko: KamekoProfile;
  booking: {
    id: string;
    slot_date: string;
    cosplayer_id: string;
    total_amount: number;
    cosplayer: CosplayerProfile;
  } | null;
};

function getKamekoName(kameko: KamekoProfile): string {
  return kameko?.full_name ?? "Kameko";
}

function getKamekoHandle(kameko: KamekoProfile): string | null {
  return kameko?.handle ?? null;
}

function getCosplayerName(cosplayer: CosplayerProfile): string {
  return cosplayer?.full_name ?? "Cosplayer";
}

function getCosplayerHandle(cosplayer: CosplayerProfile): string | null {
  return cosplayer?.handle ?? null;
}

function getPackageName(pkg: PackageInfo): string {
  return pkg?.name ?? "Paket pemotretan";
}

// Type definitions for Supabase query results
type CosplayerBookingRow = {
  id: string;
  kameko_id: string;
  package_id: string;
  slot_date: string;
  start_time: string | null;
  end_time: string | null;
  total_amount: number;
  service_fee: number;
  status: string;
  created_at: string;
  kameko: KamekoProfile;
  package: PackageInfo;
};


// ============================================================
// DATA FETCHING
// ============================================================

async function fetchCosplayerPayments(
  supabase: SupabaseClient,
  userId: string
): Promise<CosplayerPaymentRow[]> {
  // Get bookings for this cosplayer
  const { data: bookings, error: bookingsError } = await supabase
    .from("bookings")
    .select("id, kameko_id, package_id, slot_date, start_time, end_time, total_amount, service_fee, status, created_at, kameko:profiles!bookings_kameko_id_fkey(full_name, handle), package:packages(name)")
    .eq("cosplayer_id", userId)
    .order("created_at", { ascending: false });

  if (bookingsError) throw bookingsError;
  if (!bookings || bookings.length === 0) return [];

  const bookingIds = bookings.map((b) => b.id);

  // Get payments for these bookings
  const { data: payments, error: paymentsError } = await supabase
    .from("payments")
    .select("id, booking_id, payment_type, amount, status, gateway, gateway_ref, created_at")
    .in("booking_id", bookingIds)
    .order("created_at", { ascending: false });

  if (paymentsError) throw paymentsError;

  // Combine data
  const bookingsById = new Map((bookings as unknown as CosplayerBookingRow[]).map((b) => [b.id, b]));
  return (payments ?? []).map((p) => {
    const booking = bookingsById.get(p.booking_id);
    return {
      ...p,
      amount: Number(p.amount),
      booking: booking
        ? {
            id: booking.id,
            kameko_name: getKamekoName(booking.kameko as KamekoProfile),
            kameko_handle: getKamekoHandle(booking.kameko as KamekoProfile),
            package_name: getPackageName(booking.package as PackageInfo),
            slot_date: booking.slot_date,
            start_time: booking.start_time,
            end_time: booking.end_time,
            total_amount: Number(booking.total_amount),
            service_fee: Number(booking.service_fee),
            status: booking.status,
          }
        : null,
    };
  });
}

async function fetchKamekoWalletTransactions(
  supabase: SupabaseClient,
  userId: string
): Promise<KamekoWalletRow[]> {
  const { data, error } = await supabase
    .from("wallet_transactions")
    .select("id, booking_id, amount, txn_type, status, description, created_at, booking:bookings!wallet_transactions_booking_id_fkey(id, slot_date, cosplayer_id, kameko_id, total_amount, cosplayer:profiles!bookings_cosplayer_id_fkey(full_name, handle))")
    .eq("kameko_id", userId)
    .order("created_at", { ascending: false });

  if (error) throw error;

  return (data ?? []).map((raw) => {
    const row = raw as unknown as WalletTxnWithRelations;
    return {
      ...row,
      amount: Number(row.amount),
      booking: row.booking
        ? {
            ...row.booking,
            total_amount: Number(row.booking.total_amount),
            cosplayer_name: getCosplayerName(row.booking.cosplayer),
            cosplayer_handle: getCosplayerHandle(row.booking.cosplayer),
          }
        : null,
    } as KamekoWalletRow;
  });
}

async function fetchAllPayments(supabase: SupabaseClient): Promise<AdminPaymentRow[]> {
  const { data: payments, error } = await supabase
    .from("payments")
    .select("id, booking_id, payment_type, amount, status, gateway, gateway_ref, created_at, booking:bookings!payments_booking_id_fkey(id, cosplayer_id, kameko_id, package_id, slot_date, total_amount, service_fee, status, cosplayer:profiles!bookings_cosplayer_id_fkey(full_name, handle), kameko:profiles!bookings_kameko_id_fkey(full_name, handle), package:packages(name))")
    .order("created_at", { ascending: false })
    .limit(500);

  if (error) throw error;

  return (payments ?? []).map((raw) => {
    const p = raw as unknown as AdminPaymentWithRelations;
    return {
      ...p,
      amount: Number(p.amount),
      booking: p.booking
        ? {
            ...p.booking,
            total_amount: Number(p.booking.total_amount),
            service_fee: Number(p.booking.service_fee),
            cosplayer_name: getCosplayerName(p.booking.cosplayer as unknown as CosplayerProfile),
            cosplayer_handle: getCosplayerHandle(p.booking.cosplayer as unknown as CosplayerProfile),
            package: p.booking.package as unknown as PackageInfo,
          }
        : null,
    } as AdminPaymentRow;
  });
}

async function fetchAllWalletTransactions(supabase: SupabaseClient): Promise<AdminWalletRow[]> {
  const { data, error } = await supabase
    .from("wallet_transactions")
    .select("id, kameko_id, booking_id, amount, txn_type, status, description, created_at, kameko:profiles!wallet_transactions_kameko_id_fkey(full_name, handle), booking:bookings!wallet_transactions_booking_id_fkey(id, slot_date, cosplayer_id, total_amount, cosplayer:profiles!bookings_cosplayer_id_fkey(full_name, handle))")
    .order("created_at", { ascending: false })
    .limit(500);

  if (error) throw error;

  return (data ?? []).map((raw) => {
    const row = raw as unknown as AdminWalletTxnWithRelations;
    return {
      ...row,
      amount: Number(row.amount),
      kameko_name: getKamekoName(row.kameko),
      kameko_handle: getKamekoHandle(row.kameko),
      booking: row.booking
        ? {
            ...row.booking,
            total_amount: Number(row.booking.total_amount),
            cosplayer_name: getCosplayerName(row.booking.cosplayer),
          }
        : null,
    } as AdminWalletRow;
  });
}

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
async function fetchPromotionTransactions(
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

// ============================================================
// COMPONENTS
// ============================================================

function AccessDeniedCard() {
  return (
    <Card className="mt-4">
      <CardContent className="py-12 text-center">
        <Users className="mx-auto size-12 text-muted-foreground mb-4" />
        <h3 className="text-lg font-semibold">Akses Terbatas</h3>
        <p className="mt-2 text-sm text-muted-foreground">
          Anda tidak memiliki akses ke tab ini. Silakan pilih tab yang sesuai dengan peran Anda.
        </p>
      </CardContent>
    </Card>
  );
}


export default function TransaksiPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl p-6 text-sm text-muted-foreground">Memuat riwayat transaksi...</div>}>
      <TransaksiPageContent searchParams={searchParams} />
    </Suspense>
  );
}
