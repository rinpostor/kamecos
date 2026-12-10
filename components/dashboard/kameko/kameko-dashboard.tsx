"use client";

import * as React from "react";
import { useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  ChevronDown,
  FileImage,
  GalleryVerticalEnd,
  LayoutGrid,
  Package,
  Star,
  Rocket,
  User,
  Wallet,
} from "lucide-react";

import {
  BookingTab,
} from "@/components/dashboard/kameko/booking-tab";
import {
  AvailabilityTab,
} from "@/components/dashboard/kameko/availability-tab";
import {
  PortfolioTab,
} from "@/components/dashboard/kameko/portfolio-tab";
import {
  PaketTab,
} from "@/components/dashboard/kameko/paket-tab";
import {
  WalletTab,
} from "@/components/dashboard/kameko/wallet-tab";
import {
  ProfilTab,
} from "@/components/dashboard/kameko/profil-tab";
import {
  ReviewList,
} from "@/components/dashboard/kameko/review-list";
import {
  GalleryUploader,
} from "@/components/dashboard/kameko/gallery-uploader";
import { PromosiTab } from "@/components/dashboard/kameko/promosi-tab";
import type { DashboardData } from "@/app/dashboard/kameko/types";
import { cn } from "@/lib/utils";

type TabId =
  | "booking"
  | "jadwal"
  | "portofolio"
  | "paket"
  | "wallet"
  | "profil"
  | "ulasan"
  | "galeri"
  | "promosi";

const TAB_LABELS: Record<TabId, string> = {
  booking: "Booking Masuk",
  jadwal: "Kelola Jadwal",
  portofolio: "Portofolio",
  paket: "Paket & Harga",
  wallet: "Payout / Wallet",
  profil: "Profil",
  ulasan: "Ulasan",
  galeri: "Galeri Hasil",
  promosi: "Promosi",
};

const TAB_ICONS: Record<TabId, React.ElementType> = {
  booking: LayoutGrid,
  jadwal: CalendarDays,
  portofolio: FileImage,
  paket: Package,
  wallet: Wallet,
  profil: User,
  ulasan: Star,
  galeri: GalleryVerticalEnd,
  promosi: Rocket,
};

type KamekoDashboardProps = {
  data: DashboardData;
  totalSaldo: number;
};

export function KamekoDashboard({
  data,
  totalSaldo,
}: KamekoDashboardProps) {
  const [activeTab, setActiveTab] = useState<TabId>("booking");

  function selectTab(tab: TabId) {
    setActiveTab(tab);
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-gradient-to-r from-secondary to-muted text-primary">
            <LayoutGrid className="size-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Dashboard Kameko</p>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Halo, {data.profile.full_name}
            </h1>
          </div>
        </div>
        <Link
          href="/kameko"
          className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium transition-colors hover:bg-accent"
        >
          <Package className="size-4" aria-hidden="true" /> Lihat profil publik
        </Link>
      </div>

      <div role="tablist" aria-label="Tab dashboard kameko" className="mb-6 flex flex-wrap gap-1 border-b border-border sm:flex-nowrap sm:overflow-x-auto sm:border-none">
        {Object.entries(TAB_LABELS).map(([key, label]) => {
          const tab = key as TabId;
          const Icon = TAB_ICONS[tab];
          const isActive = activeTab === tab;
          return (
            <button
              key={tab}
              onClick={() => selectTab(tab)}
              role="tab"
              aria-selected={isActive}
              className={cn(
                "flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "border-primary bg-gradient-to-r from-secondary to-accent text-foreground border border-blue-200 shadow-sm"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:border-border hover:bg-muted sm:border-b sm:border-transparent sm:border-b-2 sm:px-4 sm:py-3 sm:rounded-none"
              )}
            >
              <Icon className={cn("size-4", isActive ? "text-primary" : "text-muted-foreground")} />
              {label}
              {isActive ? <ChevronDown className="ml-1 size-3" /> : null}
            </button>
          );
        })}
      </div>

      <TabPanels activeTab={activeTab}>
        <TabPanel key="booking" active={activeTab === "booking"}>
          <BookingTab bookings={data.bookings} />
        </TabPanel>
        <TabPanel key="jadwal" active={activeTab === "jadwal"}>
          <AvailabilityTab availability={data.availability} />
        </TabPanel>
        <TabPanel key="portofolio" active={activeTab === "portofolio"}>
          <PortfolioTab portfolio={data.portfolio} profileId={data.profile.id} />
        </TabPanel>
        <TabPanel key="paket" active={activeTab === "paket"}>
          <PaketTab packages={data.packages} />
        </TabPanel>
        <TabPanel key="wallet" active={activeTab === "wallet"}>
          <WalletTab transactions={data.wallet} totalSaldo={totalSaldo} />
        </TabPanel>
        <TabPanel key="profil" active={activeTab === "profil"}>
          <ProfilTab profile={data.profile} />
        </TabPanel>
        <TabPanel key="ulasan" active={activeTab === "ulasan"}>
          <ReviewList reviews={data.ulasan} />
        </TabPanel>
        <TabPanel key="galeri" active={activeTab === "galeri"}>
          <GalleryUploader gallery={data.galeri} bookings={data.bookings} />
        </TabPanel>
        <TabPanel key="promosi" active={activeTab === "promosi"}>
          <PromosiTab
            metrics={data.promosi}
            isVerified={data.profile.is_verified}
            portfolioCount={data.portfolio.length}
          />
        </TabPanel>
      </TabPanels>
    </div>
  );
}

type TabPanelsProps = {
  activeTab: TabId;
  children: React.ReactNode;
};

function TabPanels({ activeTab, children }: TabPanelsProps) {
  const panels = React.Children.toArray(children) as React.ReactElement[];
  const tabOrder: TabId[] = [
    "booking",
    "jadwal",
    "portofolio",
    "paket",
    "wallet",
    "profil",
    "ulasan",
    "galeri",
    "promosi",
  ];
  return (
    <>
      {panels.map((panel, index) => {
        const tabKey = tabOrder[index];
        const isActive = activeTab === tabKey;
        return (
          <div
            key={tabKey}
            role="tabpanel"
            id={`panel-${tabKey}`}
            hidden={!isActive}
            className={cn("mt-4", !isActive ? "hidden" : "block")}
          >
            {panel}
          </div>
        );
      })}
    </>
  );
}

type TabPanelProps = {
  active: boolean;
  children: React.ReactNode;
};

function TabPanel({ active, children }: TabPanelProps) {
  return <>{active ? children : null}</>;
}
