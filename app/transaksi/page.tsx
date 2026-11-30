import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import * as React from "react";
import { redirect } from "next/navigation";

import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";

import { requireAuth } from "@/lib/auth/guards";
import { dashboardPathForRole } from "@/lib/auth/roles";
import { createClient, type SupabaseClient } from "@/lib/supabase/server";
import { formatCurrency, formatDate, formatDateTime, paymentStatusLabel } from "@/app/admin/format";
import { Download, Printer, FileText, Wallet, CreditCard, Users, Filter } from "lucide-react";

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
  const [cosplayerPayments, kamekoWalletTxns, allPayments, allWalletTxns] = await Promise.all([
    fetchCosplayerPayments(supabase, viewer.id),
    fetchKamekoWalletTransactions(supabase, viewer.id),
    activeTab === "admin" || profile.role === "admin" ? fetchAllPayments(supabase) : Promise.resolve([]),
    activeTab === "admin" || profile.role === "admin" ? fetchAllWalletTransactions(supabase) : Promise.resolve([]),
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
    cosplayer: ["cosplayer"],
    kameko: ["kameko"],
    admin: ["cosplayer", "kameko", "admin"],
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
    }
  }
  switch (tab) {
    case "cosplayer": return "Riwayat pembayaran booking Anda, status, nominal, metode, dan tanggal.";
    case "kameko": return "Riwayat payout masuk ke wallet, total saldo tersedia untuk dicairkan.";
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

type AdminBookingRow = {
  id: string;
  cosplayer_id: string;
  kameko_id: string;
  package_id: string;
  slot_date: string;
  start_time: string | null;
  end_time: string | null;
  total_amount: number;
  service_fee: number;
  status: string;
  created_at: string;
  cosplayer: CosplayerProfile;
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

// ============================================================
// TYPES
// ============================================================

interface CosplayerPaymentRow {
  id: string;
  booking_id: string;
  payment_type: "full" | "refund";
  amount: number;
  status: "menunggu" | "dibayar" | "dikembalikan";
  gateway: string | null;
  gateway_ref: string | null;
  created_at: string;
  booking: {
    id: string;
    kameko_name: string;
    kameko_handle: string | null;
    package_name: string;
    slot_date: string;
    start_time: string | null;
    end_time: string | null;
    total_amount: number;
    service_fee: number;
    status: string;
  } | null;
}

interface AdminPaymentRow {
  id: string;
  booking_id: string;
  payment_type: "full" | "refund";
  amount: number;
  status: "menunggu" | "dibayar" | "dikembalikan";
  gateway: string | null;
  gateway_ref: string | null;
  created_at: string;
  booking: {
    id: string;
    cosplayer_id: string;
    kameko_id: string;
    package_id: string;
    slot_date: string;
    start_time: string | null;
    end_time: string | null;
    total_amount: number;
    service_fee: number;
    status: string;
    cosplayer_name: string;
    cosplayer_handle: string | null;
    kameko_name: string;
    kameko_handle: string | null;
    package_name: string;
  } | null;
}

interface KamekoWalletRow {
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
    cosplayer_name: string;
    cosplayer_handle: string | null;
  } | null;
}


interface AdminWalletRow {
  id: string;
  kameko_id: string;
  booking_id: string | null;
  amount: number;
  txn_type: "kredit" | "debit";
  status: string;
  description: string | null;
  created_at: string;
  kameko_name: string;
  kameko_handle: string | null;
  booking: {
    id: string;
    slot_date: string;
    cosplayer_id: string;
    total_amount: number;
    cosplayer_name: string;
    cosplayer_handle: string | null;
  } | null;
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

function EmptyState({ icon: Icon, title, description }: { icon: React.ComponentType<{ className?: string }>; title: string; description: string }) {
  return (
    <Card className="mt-4">
      <CardContent className="py-12 text-center">
        <Icon className="mx-auto size-12 text-muted-foreground mb-4" />
        <h3 className="text-lg font-semibold">{title}</h3>
        <p className="mt-2 text-sm text-muted-foreground">{description}</p>
      </CardContent>
    </Card>
  );
}

function PaymentStatusBadge({ status }: { status: string }) {
  const variants: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
    menunggu: "secondary",
    dibayar: "default",
    dikembalikan: "destructive",
  };
  return (
    <Badge variant={variants[status] ?? "outline"} className="text-xs">
      {paymentStatusLabel(status)}
    </Badge>
  );
}

function WalletTxnTypeBadge({ type }: { type: string }) {
  return (
    <Badge variant={type === "kredit" ? "default" : "secondary"} className="text-xs">
      {type === "kredit" ? "Masuk (Kredit)" : "Keluar (Debit)"}
    </Badge>
  );
}

// Cosplayer Payments Tab
function CosplayerPaymentsTab({
  payments,
  isAdmin,
  allPayments,
}: {
  payments: CosplayerPaymentRow[];
  isAdmin: boolean;
  allPayments: AdminPaymentRow[];
}) {
  const data = isAdmin ? allPayments : payments;

  if (data.length === 0) {
    return (
      <EmptyState
        icon={CreditCard}
        title="Belum ada pembayaran"
        description={isAdmin ? "Belum ada transaksi pembayaran di sistem." : "Anda belum memiliki riwayat pembayaran booking."}
      />
    );
  }

  return (
    <div className="space-y-4 mt-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          Menampilkan {data.length} transaksi pembayaran
        </p>
        <Button variant="outline" size="sm" onClick={() => window.print()}>
          <Printer className="mr-2 size-4" />
          Cetak
        </Button>
      </div>

      <div className="rounded-lg border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr>
              <th className="text-left p-3 font-medium">Tanggal</th>
              <th className="text-left p-3 font-medium">Booking</th>
              <th className="text-left p-3 font-medium hidden md:table-cell">Kameko</th>
              <th className="text-left p-3 font-medium">Jenis</th>
              <th className="text-right p-3 font-medium">Nominal</th>
              <th className="text-center p-3 font-medium">Status</th>
              <th className="text-left p-3 font-medium hidden lg:table-cell">Metode</th>
              <th className="text-right p-3 font-medium">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {data.map((payment) => {
              const booking = payment.booking;
              return (
                <tr key={payment.id} className="hover:bg-muted/30">
                  <td className="p-3 whitespace-nowrap">{formatDateTime(payment.created_at)}</td>
                  <td className="p-3">
                    <div className="font-medium">#{booking?.id.slice(0, 8).toUpperCase() ?? "-"}</div>
                    <div className="text-xs text-muted-foreground">
                      {booking?.package_name} • {booking?.slot_date}
                      {booking?.start_time && ` • ${booking.start_time.slice(0, 5)}`}
                    </div>
                  </td>
                  <td className="p-3 hidden md:table-cell">
                    {booking?.kameko_name}
                    {booking?.kameko_handle && (
                      <span className="ml-2 text-xs text-muted-foreground">{booking.kameko_handle}</span>
                    )}
                  </td>
                  <td className="p-3">
                    <Badge variant="outline" className="text-xs">
                      {payment.payment_type === "full" ? "Pembayaran Penuh" : "Pengembalian"}
                    </Badge>
                  </td>
                  <td className="p-3 text-right font-medium tabular-nums">
                    {formatCurrency(payment.amount)}
                  </td>
                  <td className="p-3 text-center">
                    <PaymentStatusBadge status={payment.status} />
                  </td>
                  <td className="p-3 hidden lg:table-cell text-sm text-muted-foreground">
                    {payment.gateway ?? "Manual"}
                    {payment.gateway_ref && (
                      <span className="ml-2 font-mono text-xs">{payment.gateway_ref}</span>
                    )}
                  </td>
                  <td className="p-3 text-right">
                    <Button variant="ghost" size="icon" onClick={() => downloadInvoice(payment, booking)}>
                      <FileText className="size-4" />
                      <span className="sr-only">Unduh Invoice</span>
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// Kameko Wallet Tab
function KamekoWalletTab({
  walletTxns,
  isAdmin,
  allWalletTxns,
}: {
  walletTxns: KamekoWalletRow[];
  isAdmin: boolean;
  allWalletTxns: AdminWalletRow[];
}) {
  const data = isAdmin ? allWalletTxns : walletTxns;

  // Calculate balance
  const balance = data.reduce((acc, txn) => {
    if (txn.txn_type === "kredit") return acc + txn.amount;
    return acc - txn.amount;
  }, 0);

  const totalKredit = data.filter((t) => t.txn_type === "kredit").reduce((acc, t) => acc + t.amount, 0);
  const totalDebit = data.filter((t) => t.txn_type === "debit").reduce((acc, t) => acc + t.amount, 0);

  if (data.length === 0) {
    return (
      <div className="space-y-4 mt-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Card>
            <CardContent className="py-4">
              <p className="text-sm text-muted-foreground">Total Saldo</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{formatCurrency(0)}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="py-4">
              <p className="text-sm text-muted-foreground">Total Masuk</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-green-600">{formatCurrency(0)}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="py-4">
              <p className="text-sm text-muted-foreground">Total Keluar</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-red-600">{formatCurrency(0)}</p>
            </CardContent>
          </Card>
        </div>
        <EmptyState
          icon={Wallet}
          title="Belum ada transaksi wallet"
          description={isAdmin ? "Belum ada transaksi payout di sistem." : "Anda belum menerima payout apapun."}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4 mt-4">
      {/* Balance Cards */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="py-4">
            <div className="flex items-center gap-2">
              <Wallet className="size-5 text-primary" />
              <p className="text-sm text-muted-foreground">Saldo Tersedia</p>
            </div>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{formatCurrency(balance)}</p>
            <p className="mt-1 text-xs text-muted-foreground">Dapat dicairkan kapan saja</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <div className="flex items-center gap-2">
              <Wallet className="size-5 text-green-600" />
              <p className="text-sm text-muted-foreground">Total Masuk (Kredit)</p>
            </div>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-green-600">{formatCurrency(totalKredit)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <div className="flex items-center gap-2">
              <Wallet className="size-5 text-red-600" />
              <p className="text-sm text-muted-foreground">Total Keluar (Debit)</p>
            </div>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-red-600">{formatCurrency(totalDebit)}</p>
          </CardContent>
        </Card>
      </div>

      {/* Transaction List */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          Menampilkan {data.length} transaksi wallet
        </p>
        <Button variant="outline" size="sm" onClick={() => window.print()}>
          <Printer className="mr-2 size-4" />
          Cetak
        </Button>
      </div>

      <div className="rounded-lg border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr>
              <th className="text-left p-3 font-medium">Tanggal</th>
              <th className="text-left p-3 font-medium">Booking</th>
              <th className="text-left p-3 font-medium hidden md:table-cell">Cosplayer</th>
              <th className="text-center p-3 font-medium">Jenis</th>
              <th className="text-right p-3 font-medium">Nominal</th>
              <th className="text-center p-3 font-medium">Status</th>
              <th className="text-left p-3 font-medium">Keterangan</th>
              <th className="text-right p-3 font-medium">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {data.map((txn) => (
              <tr key={txn.id} className="hover:bg-muted/30">
                <td className="p-3 whitespace-nowrap">{formatDateTime(txn.created_at)}</td>
                <td className="p-3">
                  {txn.booking ? (
                    <>
                      <div className="font-medium">#{txn.booking.id.slice(0, 8).toUpperCase()}</div>
                      <div className="text-xs text-muted-foreground">{txn.booking.slot_date}</div>
                    </>
                  ) : (
                    <span className="text-muted-foreground">-</span>
                  )}
                </td>
                <td className="p-3 hidden md:table-cell">
                  {txn.booking?.cosplayer_name}
                  {txn.booking?.cosplayer_handle && (
                    <span className="ml-2 text-xs text-muted-foreground">{txn.booking.cosplayer_handle}</span>
                  )}
                </td>
                <td className="p-3 text-center">
                  <WalletTxnTypeBadge type={txn.txn_type} />
                </td>
                <td className="p-3 text-right font-medium tabular-nums">
                  {formatCurrency(txn.amount)}
                </td>
                <td className="p-3 text-center">
                  <Badge variant="outline" className="text-xs capitalize">{txn.status}</Badge>
                </td>
                <td className="p-3 text-sm text-muted-foreground max-w-xs truncate">
                  {txn.description ?? "-"}
                </td>
                <td className="p-3 text-right">
                  {txn.booking && (
                    <Button variant="ghost" size="icon" onClick={() => downloadInvoice(txn, txn.booking)}>
                      <FileText className="size-4" />
                      <span className="sr-only">Unduh Invoice</span>
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// Admin Transactions Tab
function AdminTransactionsTab({
  allPayments,
  allWalletTxns,
}: {
  allPayments: AdminPaymentRow[];
  allWalletTxns: AdminWalletRow[];
}) {
  // Combine all transactions into a unified list
  const allTransactions = [
    ...allPayments.map((p) => ({
      id: p.id,
      type: "payment" as const,
      date: p.created_at,
      bookingId: p.booking_id,
      amount: p.amount,
      status: p.status,
      paymentType: p.payment_type,
      gateway: p.gateway,
      gatewayRef: p.gateway_ref,
      cosplayerName: p.booking?.cosplayer_name,
      cosplayerHandle: p.booking?.cosplayer_handle,
      kamekoName: p.booking?.kameko_name,
      kamekoHandle: p.booking?.kameko_handle,
      packageName: p.booking?.package_name,
      slotDate: p.booking?.slot_date,
      bookingStatus: p.booking?.status,
    })),
    ...allWalletTxns.map((w) => ({
      id: w.id,
      type: "wallet" as const,
      date: w.created_at,
      bookingId: w.booking_id,
      amount: w.amount,
      status: w.status,
      txnType: w.txn_type,
      description: w.description,
      cosplayerName: w.booking?.cosplayer_name,
      cosplayerHandle: w.booking?.cosplayer_handle,
      kamekoName: w.kameko_name,
      kamekoHandle: w.kameko_handle,
      slotDate: w.booking?.slot_date,
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  // Filter state - use useMemo for derived state instead of useEffect
  const [filters, setFilters] = React.useState({
    type: "all",
    status: "all",
    search: "",
    dateFrom: "",
    dateTo: "",
  });

  // Derived filtered transactions (no useEffect needed)
  const filteredTransactions = React.useMemo(() => {
    let result = allTransactions;

    if (filters.type !== "all") {
      result = result.filter((t) => t.type === filters.type);
    }
    if (filters.status !== "all") {
      result = result.filter((t) => t.status === filters.status);
    }
    if (filters.search) {
      const search = filters.search.toLowerCase();
      result = result.filter(
        (t) =>
          t.cosplayerName?.toLowerCase().includes(search) ||
          t.kamekoName?.toLowerCase().includes(search) ||
          t.bookingId?.toLowerCase().includes(search) ||
          String((t as { gatewayRef?: string }).gatewayRef ?? "").toLowerCase().includes(search)
      );
    }
    if (filters.dateFrom) {
      result = result.filter((t) => new Date(t.date) >= new Date(filters.dateFrom));
    }
    if (filters.dateTo) {
      result = result.filter((t) => new Date(t.date) <= new Date(filters.dateTo + "T23:59:59"));
    }

    return result;
  }, [allTransactions, filters]);

  return (
    <div className="space-y-4 mt-4">
      {/* Filters */}
      <Card>
        <CardContent className="py-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2">
              <Select value={filters.type} onValueChange={(v) => setFilters((f) => ({ ...f, type: v }))}>
                <SelectTrigger className="w-[160px]">
                  <SelectValue placeholder="Jenis" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua</SelectItem>
                  <SelectItem value="payment">Pembayaran</SelectItem>
                  <SelectItem value="wallet">Wallet</SelectItem>
                </SelectContent>
              </Select>
              <Select value={filters.status} onValueChange={(v) => setFilters((f) => ({ ...f, status: v }))}>
                <SelectTrigger className="w-[160px]">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua</SelectItem>
                  <SelectItem value="menunggu">Menunggu</SelectItem>
                  <SelectItem value="dibayar">Dibayar</SelectItem>
                  <SelectItem value="dikembalikan">Dikembalikan</SelectItem>
                  <SelectItem value="selesai">Selesai</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                </SelectContent>
              </Select>
              <div className="relative">
                <Filter className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                <Input
                  type="search"
                  placeholder="Cari nama, ID booking, ref..."
                  value={filters.search}
                  onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
                  className="pl-10 w-[280px]"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Input
                type="date"
                placeholder="Dari"
                value={filters.dateFrom}
                onChange={(e) => setFilters((f) => ({ ...f, dateFrom: e.target.value }))}
                className="w-[160px]"
              />
              <Input
                type="date"
                placeholder="Sampai"
                value={filters.dateTo}
                onChange={(e) => setFilters((f) => ({ ...f, dateTo: e.target.value }))}
                className="w-[160px]"
              />
              <Button variant="outline" size="sm" onClick={() => window.print()}>
                <Printer className="mr-2 size-4" />
                Cetak
              </Button>
              <Button variant="outline" size="sm" onClick={() => exportToCSV(filteredTransactions)}>
                <Download className="mr-2 size-4" />
                Export CSV
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {filteredTransactions.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="Tidak ada transaksi"
          description="Tidak ada transaksi yang cocok dengan filter Anda."
        />
      ) : (
        <div className="rounded-lg border overflow-hidden">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between p-3 border-b bg-muted/50">
            <p className="text-sm text-muted-foreground">
              Menampilkan {filteredTransactions.length} dari {allTransactions.length} transaksi
            </p>
          </div>
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr>
                <th className="text-left p-3 font-medium">Tanggal</th>
                <th className="text-left p-3 font-medium">Jenis</th>
                <th className="text-left p-3 font-medium">Booking</th>
                <th className="text-left p-3 font-medium hidden md:table-cell">Cosplayer</th>
                <th className="text-left p-3 font-medium hidden lg:table-cell">Kameko</th>
                <th className="text-right p-3 font-medium">Nominal</th>
                <th className="text-center p-3 font-medium">Status</th>
                <th className="text-left p-3 font-medium">Detail</th>
                <th className="text-right p-3 font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filteredTransactions.map((txn) => (
                <tr key={txn.id} className="hover:bg-muted/30">
                  <td className="p-3 whitespace-nowrap">{formatDateTime(txn.date)}</td>
                  <td className="p-3">
                    <Badge variant={txn.type === "payment" ? "default" : "secondary"} className="text-xs">
                      {txn.type === "payment" ? "Pembayaran" : "Wallet"}
                    </Badge>
                  </td>
                  <td className="p-3">
                    <div className="font-medium">#{txn.bookingId?.slice(0, 8).toUpperCase() ?? "-"}</div>
                    {txn.slotDate && <div className="text-xs text-muted-foreground">{txn.slotDate}</div>}
                  </td>
                  <td className="p-3 hidden md:table-cell">
                    {txn.cosplayerName}
                    {txn.cosplayerHandle && <span className="ml-2 text-xs text-muted-foreground">{txn.cosplayerHandle}</span>}
                  </td>
                  <td className="p-3 hidden lg:table-cell">
                    {txn.kamekoName}
                    {txn.kamekoHandle && <span className="ml-2 text-xs text-muted-foreground">{txn.kamekoHandle}</span>}
                  </td>
                  <td className="p-3 text-right font-medium tabular-nums">
                    {formatCurrency(txn.amount)}
                  </td>
                  <td className="p-3 text-center">
                    {txn.type === "payment" ? (
                      <PaymentStatusBadge status={txn.status} />
                    ) : (
                      <Badge variant="outline" className="text-xs capitalize">{txn.status}</Badge>
                    )}
                  </td>
                  <td className="p-3 text-sm text-muted-foreground max-w-xs truncate">
                    {txn.type === "payment"
                      ? `${txn.paymentType === "full" ? "Pembayaran Penuh" : "Refund"} • ${txn.gateway ?? "Manual"}`
                      : `${txn.txnType === "kredit" ? "Masuk" : "Keluar"} • ${txn.description ?? "-"}`}
                  </td>
                  <td className="p-3 text-right">
                    <Button variant="ghost" size="icon" onClick={() => downloadInvoice(txn)}>
                      <FileText className="size-4" />
                      <span className="sr-only">Unduh Invoice</span>
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ============================================================
// PDF/INVOICE GENERATION (Client-side)
// ============================================================

type InvoicePayment = object;
type InvoiceBooking = object | null | undefined;

function downloadInvoice(payment: InvoicePayment, booking?: InvoiceBooking) {
  // Simple client-side PDF generation using browser print
  // In production, you might want to use a library like jsPDF or generate on server

  // Create a printable invoice window
  const printWindow = window.open("", "_blank", "width=800,height=600");
  if (!printWindow) {
    alert("Popup diblokir. Izinkan popup untuk mengunduh invoice.");
    return;
  }

  const html = generateInvoiceHTML({ payment, booking });
  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.focus();
  printWindow.print();
}

function generateInvoiceHTML({ payment, booking }: { payment: object; booking: object | null | undefined }): string {
  const p = payment as { payment_type?: string; gateway_ref?: string; id?: string; amount?: number; created_at?: string; status?: string; gateway?: string; txn_type?: string; description?: string; kameko_name?: string; kameko_handle?: string; cosplayer_name?: string; cosplayer_handle?: string; package_name?: string; slot_date?: string };
  const b = booking as { id?: string; kameko_name?: string; kameko_handle?: string; cosplayer_name?: string; cosplayer_handle?: string; package_name?: string; slot_date?: string } | null;
  
  const isPayment = p.payment_type !== undefined;
  const title = isPayment ? "Invoice Pembayaran" : "Invoice Payout";
  const ref = isPayment ? p.gateway_ref : p.id;
  const amount = p.amount ?? 0;
  const date = p.created_at ? formatDateTime(p.created_at) : "-";
  const status = isPayment ? paymentStatusLabel(p.status ?? "") : p.status ?? "";

  return `
<!DOCTYPE html>
<html>
<head>
  <title>${title} - ${ref}</title>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 20px; color: #111; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 30px; padding-bottom: 20px; border-bottom: 2px solid #e5e7eb; }
    .logo { font-size: 24px; font-weight: 700; color: #111; }
    .invoice-title { text-align: right; }
    .invoice-title h1 { margin: 0; font-size: 28px; font-weight: 600; }
    .invoice-title p { margin: 4px 0 0; color: #6b7280; }
    .details { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 30px; }
    .detail-box h3 { margin: 0 0 12px; font-size: 14px; font-weight: 600; color: #374151; text-transform: uppercase; letter-spacing: 0.05em; }
    .detail-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #f3f4f6; }
    .detail-row:last-child { border-bottom: none; }
    .detail-label { color: #6b7280; }
    .detail-value { font-weight: 500; text-align: right; }
    .amount-box { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 20px; margin-bottom: 30px; text-align: center; }
    .amount-label { font-size: 14px; color: #6b7280; margin-bottom: 8px; }
    .amount-value { font-size: 32px; font-weight: 700; color: #111; }
    .status-badge { display: inline-block; padding: 4px 12px; border-radius: 9999px; font-size: 12px; font-weight: 600; }
    .status-menunggu { background: #fef3c7; color: #92400e; }
    .status-dibayar { background: #d1fae5; color: #065f46; }
    .status-dikembalikan { background: #fee2e2; color: #991b1b; }
    .status-selesai { background: #d1fae5; color: #065f46; }
    .footer { margin-top: 40px; padding-top: 20px; border-top: 1px solid #e5e7eb; text-align: center; color: #6b7280; font-size: 12px; }
    @media print { body { padding: 0; } .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="header">
    <div class="logo">Kamecos</div>
    <div class="invoice-title">
      <h1>${title}</h1>
      <p>Ref: ${ref}</p>
    </div>
  </div>

  <div class="details">
    <div class="detail-box">
      <h3>Detail Transaksi</h3>
      <div class="detail-row"><span class="detail-label">Tanggal</span><span class="detail-value">${date}</span></div>
      <div class="detail-row"><span class="detail-label">Status</span><span class="detail-value"><span class="status-badge status-${p.status}">${status}</span></span></div>
      ${isPayment ? `
      <div class="detail-row"><span class="detail-label">Jenis</span><span class="detail-value">${p.payment_type === "full" ? "Pembayaran Penuh" : "Pengembalian Dana"}</span></div>
      <div class="detail-row"><span class="detail-label">Metode</span><span class="detail-value">${p.gateway ?? "Manual"}</span></div>
      ` : `
      <div class="detail-row"><span class="detail-label">Jenis</span><span class="detail-value">${p.txn_type === "kredit" ? "Masuk (Kredit)" : "Keluar (Debit)"}</span></div>
      `}
      ${p.gateway_ref ? `<div class="detail-row"><span class="detail-label">Referensi</span><span class="detail-value">${p.gateway_ref}</span></div>` : ""}
    </div>

    <div class="detail-box">
      <h3>${isPayment ? "Detail Booking" : "Detail Payout"}</h3>
      ${b ? `
      <div class="detail-row"><span class="detail-label">Booking ID</span><span class="detail-value">#${b.id?.slice(0, 8).toUpperCase() ?? ""}</span></div>
      <div class="detail-row"><span class="detail-label">${isPayment ? "Kameko" : "Cosplayer"}</span><span class="detail-value">${isPayment ? b.kameko_name : b.cosplayer_name}</span></div>
      ${isPayment && b.kameko_handle ? `<div class="detail-row"><span class="detail-label">Handle</span><span class="detail-value">${b.kameko_handle}</span></div>` : ""}
      ${!isPayment && b.cosplayer_handle ? `<div class="detail-row"><span class="detail-label">Handle</span><span class="detail-value">${b.cosplayer_handle}</span></div>` : ""}
      <div class="detail-row"><span class="detail-label">Tanggal Sesi</span><span class="detail-value">${b.slot_date}</span></div>
      ${isPayment && b.package_name ? `<div class="detail-row"><span class="detail-label">Paket</span><span class="detail-value">${b.package_name}</span></div>` : ""}
      ` : `<div class="detail-row"><span class="detail-label">-</span><span class="detail-value">Tidak tersedia</span></div>`}
    </div>
  </div>

  <div class="amount-box">
    <div class="amount-label">Total Nominal</div>
    <div class="amount-value">${formatCurrency(amount)}</div>
  </div>

  <div class="footer">
    <p>Invoice ini dibuat otomatis oleh sistem Kamecos pada ${formatDateTime(new Date().toISOString())}</p>
    <p>Untuk pertanyaan, hubungi support@kamecos.com</p>
  </div>
</body>
</html>
  `;
}

type ExportTransaction = Record<string, unknown>;

function exportToCSV(transactions: ExportTransaction[]) {
  const headers = [
    "Tanggal",
    "Jenis",
    "Booking ID",
    "Cosplayer",
    "Kameko",
    "Nominal",
    "Status",
    "Detail",
  ];

  const rows = transactions.map((t) => {
    const tx = t as { date?: string; type?: string; bookingId?: string; cosplayerName?: string; kamekoName?: string; amount?: number; status?: string; paymentType?: string; gateway?: string; txnType?: string; description?: string };
    return [
      tx.date ? formatDateTime(tx.date) : "-",
      tx.type === "payment" ? "Pembayaran" : "Wallet",
      `#${tx.bookingId?.slice(0, 8).toUpperCase() ?? "-"}`,
      tx.cosplayerName ?? "-",
      tx.kamekoName ?? "-",
      tx.amount !== undefined ? formatCurrency(tx.amount) : "-",
      tx.type === "payment" ? paymentStatusLabel(tx.status ?? "") : tx.status ?? "-",
      tx.type === "payment"
        ? `${tx.paymentType === "full" ? "Pembayaran Penuh" : "Refund"} • ${tx.gateway ?? "Manual"}`
        : `${tx.txnType === "kredit" ? "Masuk" : "Keluar"} • ${tx.description ?? "-"}`,
    ];
  });

  const csvContent = [headers, ...rows]
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
    .join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `transaksi-kamecos-${formatDate(new Date().toISOString()).replace(/\s/g, "-")}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}

export default function TransaksiPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl p-6 text-sm text-muted-foreground">Memuat riwayat transaksi...</div>}>
      <TransaksiPageContent searchParams={searchParams} />
    </Suspense>
  );
}