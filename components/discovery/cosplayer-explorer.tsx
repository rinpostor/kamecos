"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search, SlidersHorizontal } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { initials } from "@/lib/format";
import type { Cosplayer } from "@/lib/seed";

type CosplayerExplorerProps = {
  cosplayers: Cosplayer[];
  cities?: string[];
  genres?: string[];
};

export function CosplayerExplorer({
  cosplayers,
  cities: citiesProp,
  genres: genresProp,
}: CosplayerExplorerProps) {
  const [q, setQ] = useState("");
  const [city, setCity] = useState<string>("all");
  const [genre, setGenre] = useState<string>("all");

  const cities = useMemo(
    () => citiesProp ?? Array.from(new Set(cosplayers.map((c) => c.city))).sort(),
    [citiesProp, cosplayers]
  );
  const genres = useMemo(
    () =>
      genresProp ??
      Array.from(
        new Set(cosplayers.flatMap((c) => (c.genres?.length ? c.genres : [c.genre])))
      ).sort(),
    [genresProp, cosplayers]
  );

  const results = useMemo(() => {
    const query = q.trim().toLowerCase();
    return cosplayers.filter((c) => {
      if (city !== "all" && c.city !== city) return false;
      const cGenres = c.genres?.length ? c.genres : [c.genre];
      if (genre !== "all" && !cGenres.includes(genre)) return false;
      if (query) {
        const hay = `${c.name} ${c.handle} ${c.city} ${c.bio} ${cGenres.join(" ")}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [cosplayers, q, city, genre]);

  const hasFilter = q || city !== "all" || genre !== "all";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative flex-1 sm:min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari nama, handle, genre…"
            className="pl-9"
            aria-label="Cari cosplayer"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SlidersHorizontal className="size-4 text-muted-foreground" aria-hidden="true" />
          <Select value={city} onValueChange={setCity}>
            <SelectTrigger className="w-[160px]" aria-label="Filter kota">
              <SelectValue placeholder="Kota" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua kota</SelectItem>
              {cities.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={genre} onValueChange={setGenre}>
            <SelectTrigger className="w-[170px]" aria-label="Filter genre">
              <SelectValue placeholder="Genre" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua genre</SelectItem>
              {genres.map((g) => (
                <SelectItem key={g} value={g}>
                  {g}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {hasFilter && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setQ("");
                setCity("all");
                setGenre("all");
              }}
            >
              Reset
            </Button>
          )}
        </div>
      </div>

      <p className="text-sm text-muted-foreground">
        Menampilkan <span className="font-medium text-foreground">{results.length}</span> cosplayer
      </p>

      {results.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
          Tidak ada cosplayer yang cocok dengan filter. Coba ubah pencarian.
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {results.map((c) => (
            <CosplayerCard key={c.id} c={c} />
          ))}
        </div>
      )}
    </div>
  );
}

function CosplayerCard({ c }: { c: Cosplayer }) {
  const genres = c.genres?.length ? c.genres : [c.genre];
  return (
    <Card className="h-full transition-shadow hover:shadow-md">
      <CardContent className="flex gap-4 p-5">
        <Avatar className="size-14 shrink-0 text-sm">
          {c.avatarUrl ? (
            <AvatarImage src={c.avatarUrl} alt={c.name} className="object-cover" />
          ) : null}
          <AvatarFallback
            className={`bg-gradient-to-br ${c.avatarGradient ?? "from-pink-400 to-violet-500"} font-semibold text-white`}
          >
            {initials(c.name)}
          </AvatarFallback>
        </Avatar>

        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold leading-tight">
                <Link
                  href={`/profil/cosplayer/${c.id}`}
                  className="-my-1 inline-flex min-h-9 items-center py-1 hover:underline"
                >
                  {c.name}
                </Link>
              </h3>
              {c.promoted ? <Badge variant="secondary">Dipromosikan</Badge> : null}
            </div>
            <p className="text-xs text-muted-foreground">
              {c.handle} · {c.city}
            </p>
          </div>

          <p className="line-clamp-2 text-sm text-muted-foreground">{c.bio}</p>

          <div className="flex flex-wrap gap-1.5">
            {genres.map((g) => (
              <Badge key={g} variant="outline" className="text-[11px]">
                {g}
              </Badge>
            ))}
          </div>

          <Button asChild className="mt-1 w-full" variant="outline">
            <Link href={`/profil/cosplayer/${c.id}`}>Lihat profil</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
