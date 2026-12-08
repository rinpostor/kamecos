import type { Metadata } from "next";
import { Suspense } from "react";
import { Camera } from "lucide-react";
import { connection } from "next/server";

import { KamekoExplorer } from "@/components/discovery/kameko-explorer";
import { ExplorerSkeleton } from "@/components/discovery/explorer-skeleton";
import { fetchFilterOptions, fetchKamekos } from "@/lib/data";

export const metadata: Metadata = {
  title: "Jelajahi Fotografer | Kamecos",
  description:
    "Temukan fotografer cosplay (Kameko) yang cocok: filter kota, gaya pemotretan, dan status verifikasi.",
};

/*
  Konsep: dengan cacheComponents, pembacaan data per-request (connection() +
  query Supabase) tidak boleh berada di luar <Suspense> — itu memblokir
  prerender static shell. Jadi header tetap statis, daftar fotografer
  di-stream menyusul di balik boundary.
*/
async function KamekoResults() {
  await connection();
  const [kamekos, filters] = await Promise.all([
    fetchKamekos(),
    fetchFilterOptions(),
  ]);

  return <KamekoExplorer kamekos={kamekos} cities={filters.cities} styles={filters.styles} />;
}

export default function KamekoPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="mb-8 flex items-start gap-3">
        <div className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-lg bg-gradient-to-r from-secondary to-muted text-primary">
          <Camera className="size-5" aria-hidden="true" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Jelajahi Fotografer</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground sm:text-base">
            Temukan fotografer cosplay yang sesuai. Filter berdasarkan kota, gaya pemotretan,
            dan status verifikasi, lalu buka profil untuk melihat portofolio, ulasan, dan paket.
          </p>
        </div>
      </div>

      <Suspense fallback={<ExplorerSkeleton label="Memuat daftar fotografer..." />}>
        <KamekoResults />
      </Suspense>
    </div>
  );
}