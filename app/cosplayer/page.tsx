import type { Metadata } from "next";
import { Suspense } from "react";
import { Users } from "lucide-react";
import { connection } from "next/server";

import { CosplayerExplorer } from "@/components/discovery/cosplayer-explorer";
import { ExplorerSkeleton } from "@/components/discovery/explorer-skeleton";
import { fetchAllCosplayers, fetchFilterOptions } from "@/lib/data";

export const metadata: Metadata = {
  title: "Jelajahi Cosplayer | Kamecos",
  description:
    "Temukan cosplayer untuk kolaborasi atau sesi pemotretan: filter kota dan genre favoritmu.",
};

/*
  Konsep: sama seperti /kameko — data per-request dibungkus <Suspense> agar
  header halaman tetap masuk static shell dan tidak memblokir prerender.
*/
async function CosplayerResults() {
  await connection();
  const [cosplayers, filters] = await Promise.all([
    fetchAllCosplayers(),
    fetchFilterOptions(),
  ]);

  return (
    <CosplayerExplorer cosplayers={cosplayers} cities={filters.cities} genres={filters.genres} />
  );
}

export default function CosplayerPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="mb-8 flex items-start gap-3">
        <div className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-lg bg-gradient-to-r from-secondary to-muted text-primary">
          <Users className="size-5" aria-hidden="true" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Jelajahi Cosplayer</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground sm:text-base">
            Temukan cosplayer untuk kolaborasi atau sesi pemotretan. Filter berdasarkan kota dan genre,
            lalu buka profil untuk melihat bio dan portofolio.
          </p>
        </div>
      </div>

      <Suspense fallback={<ExplorerSkeleton label="Memuat daftar cosplayer..." />}>
        <CosplayerResults />
      </Suspense>
    </div>
  );
}