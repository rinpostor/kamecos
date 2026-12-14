import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

import { BookingPanel } from "./booking-panel";
import CosplayLabDataPanel from "../../components/admin/cosplaylab-data";
import { getAdminDashboardData } from "./data";
import { formatCurrency } from "./format";
import { KamekoPanel } from "./kameko-panel";
import { PackagePanel } from "./package-panel";
import PromosiDataPanel from "../../components/admin/promosi-data";
import { PromotionClaimsPanel } from "../../components/admin/promotion-claims-panel";
import { PromotionPlansPanel } from "../../components/admin/promotion-plans-panel";
import PromotionHistoryPanel from "../../components/admin/promotion-history-panel";
import { UserPanel } from "./user-panel";
import { SupportPanel } from "../../components/admin/support-panel";
import { getSupportThread, listSupportThreads } from "@/lib/support/chat";
import { replySupportThread, updateSupportThreadStatus } from "./support-actions";

export const metadata: Metadata = {
  title: "Dashboard Admin",
  description: "Kelola paket, kameko, booking, laporan, dan pengguna Kamecos.",
};

const tabs = [
  { id: "paket", label: "Paket" },
  { id: "kameko", label: "Kameko" },
  { id: "booking", label: "Booking" },
  { id: "pengguna", label: "Pengguna" },
  { id: "cosplaylab", label: "Cosplay Lab" },
  { id: "promosi", label: "Promosi" },
  { id: "riwayat-promosi", label: "Riwayat Promosi" },
  { id: "paket-promosi", label: "Paket Promosi" },
  { id: "bantuan", label: "Bantuan" },
] as const;

type AdminTab = (typeof tabs)[number]["id"];
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function singleValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

async function AdminContent({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const [query, data] = await Promise.all([searchParams, getAdminDashboardData()]);
  const requestedTab = singleValue(query.tab);
  const activeTab: AdminTab = tabs.some((tab) => tab.id === requestedTab)
    ? (requestedTab as AdminTab)
    : "paket";
  const message = singleValue(query.message);
  const tone = singleValue(query.tone) === "error" ? "error" : "success";
  const requestedThread = singleValue(query.thread);
  const supportThreads = activeTab === "bantuan" ? await listSupportThreads() : [];
  const supportDetail =
    activeTab === "bantuan" && requestedThread
      ? await getSupportThread(requestedThread)
      : null;

  const stats = [
    {
      label: "Total pengguna",
      value: data.stats.totalUsers.toLocaleString("id-ID"),
      description: "Seluruh profil terdaftar",
    },
    {
      label: "Total booking",
      value: data.stats.totalBookings.toLocaleString("id-ID"),
      description: "Semua status booking",
    },
    {
      label: "Revenue dibayar",
      value: formatCurrency(data.stats.paidRevenue),
      description: "Pembayaran full berstatus dibayar",
    },
    {
      label: "Payout pending",
      value: formatCurrency(data.stats.pendingPayout),
      description: "Debit wallet belum selesai",
    },
  ];

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-sm font-medium text-muted-foreground">Area operasional Kamecos</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Dashboard Admin</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Kelola paket platform, verifikasi kameko, intervensi booking, dan akses pengguna dari satu halaman.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <div className="hidden text-right sm:block">
            <p className="max-w-52 truncate text-sm font-medium">{data.profile.full_name ?? "Admin"}</p>
            <p className="max-w-52 truncate text-xs text-muted-foreground">{data.profile.email}</p>
          </div>
          <form action="/auth/signout" method="post">
            <Button type="submit" variant="outline" className="min-h-11">
              Keluar
            </Button>
          </form>
        </div>
      </header>

      <section aria-labelledby="report-heading" className="mt-8">
        <div className="mb-4">
          <h2 id="report-heading" className="text-lg font-semibold">
            Laporan dan statistik
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">Angka dihitung langsung dari data Supabase saat halaman dimuat.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map((stat) => (
            <Card key={stat.label} className="gap-2 py-5 shadow-none">
              <CardContent className="px-5">
                <p className="text-sm text-muted-foreground">{stat.label}</p>
                <p className="mt-2 break-words text-2xl font-semibold tracking-tight">{stat.value}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{stat.description}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <nav aria-label="Modul admin" className="mt-8 border-b">
        <ul className="grid grid-cols-2 gap-2 pb-3 sm:flex sm:flex-wrap">
          {tabs.map((tab) => (
            <li key={tab.id}>
              <Link
                href={`/admin?tab=${tab.id}`}
                aria-current={activeTab === tab.id ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center justify-center rounded-md border px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:min-w-28",
                  activeTab === tab.id
                    ? "border-blue-300 bg-gradient-to-r from-secondary to-accent text-foreground"
                    : "bg-background hover:bg-accent hover:text-accent-foreground"
                )}
              >
                {tab.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {message ? (
        <div
          role={tone === "error" ? "alert" : "status"}
          className={cn(
            "mt-5 rounded-md border px-4 py-3 text-sm leading-relaxed",
            tone === "error" ? "border-destructive/40 bg-destructive/10 text-destructive" : "border-blue-200 bg-gradient-to-r from-secondary to-muted text-foreground"
          )}
        >
          {message}
        </div>
      ) : null}

      {data.promotionClaims.length > 0 && (
        <div className="mt-8">
          <PromotionClaimsPanel claims={data.promotionClaims} />
        </div>
      )}

      <div className="mt-6">
        {activeTab === "paket" ? <PackagePanel packages={data.packages} /> : null}
        {activeTab === "kameko" ? <KamekoPanel kamekos={data.kamekos} /> : null}
        {activeTab === "booking" ? <BookingPanel bookings={data.bookings} transactions={data.bookingTransactions} /> : null}
        {activeTab === "pengguna" ? (
          <UserPanel users={data.users} currentAdminId={data.profile.id} />
        ) : null}
        {activeTab === "cosplaylab" ? <CosplayLabDataPanel /> : null}
        {activeTab === "promosi" ? <PromosiDataPanel /> : null}
        {activeTab === "riwayat-promosi" ? <PromotionHistoryPanel /> : null}
        {activeTab === "paket-promosi" ? (
          <PromotionPlansPanel
            kamekoPlans={data.kamekoPromotionPlans}
            cosplayerPlans={data.cosplayerPromotionPlans}
          />
        ) : null}
        {activeTab === "bantuan" ? (
          <SupportPanel
            threads={supportThreads}
            detail={supportDetail}
            reply={replySupportThread}
            setStatus={updateSupportThreadStatus}
          />
        ) : null}
      </div>
    </div>
  );
}

export default function AdminPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl p-6 text-sm text-muted-foreground">Memuat dashboard admin...</div>}>
      <AdminContent searchParams={searchParams} />
    </Suspense>
  );
}
