"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BadgeCheck, Search, Sparkles, Star } from "lucide-react";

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
import { formatRupiah, initials } from "@/lib/format";
import type { Kameko } from "@/lib/seed";

type SortKey = "rating" | "priceAsc" | "priceDesc" | "reviews";

type KamekoExplorerProps = {
  kamekos: Kameko[];
  cities?: string[];
  styles?: string[];
};

export function KamekoExplorer({
  kamekos,
  cities: citiesProp,
  styles: stylesProp,
}: KamekoExplorerProps) {
  const [q, setQ] = useState("");
  const [city, setCity] = useState<string>("all");
  const [style, setStyle] = useState<string>("all");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [sort, setSort] = useState<SortKey>("rating");

  const cities = useMemo(
    () => citiesProp ?? Array.from(new Set(kamekos.map((k) => k.city))).sort(),
    [citiesProp, kamekos]
  );
  const styles = useMemo(
    () => stylesProp ?? Array.from(new Set(kamekos.flatMap((k) => k.styles))).sort(),
    [stylesProp, kamekos]
  );

  const results = useMemo(() => {
    const query = q.trim().toLowerCase();
    let list = kamekos.filter((k) => {
      if (city !== "all" && k.city !== city) return false;
      if (style !== "all" && !k.styles.includes(style)) return false;
      if (verifiedOnly && !k.verified) return false;
      if (query) {
        const hay = `${k.name} ${k.handle} ${k.city} ${k.bio} ${k.styles.join(" ")}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    list = [...list].sort((a, b) => {
      switch (sort) {
        case "priceAsc":
          return a.priceFrom - b.priceFrom;
        case "priceDesc":
          return b.priceFrom - a.priceFrom;
        case "reviews":
          return b.reviewCount - a.reviewCount;
        case "rating":
        default:
          return b.rating - a.rating || b.reviewCount - a.reviewCount;
      }
    });
    return list;
  }, [kamekos, q, city, style, verifiedOnly, sort]);

  return (
    <div className="space-y-6">
      {/* Filter bar */}
      <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative flex-1 sm:min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari nama, handle, gaya…"
            className="pl-9"
            aria-label="Cari fotografer"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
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

          <Select value={style} onValueChange={setStyle}>
            <SelectTrigger className="w-[170px]" aria-label="Filter gaya">
              <SelectValue placeholder="Gaya" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua gaya</SelectItem>
              {styles.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
            <SelectTrigger className="w-[170px]" aria-label="Urutkan">
              <SelectValue placeholder="Urutkan" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="rating">Rating tertinggi</SelectItem>
              <SelectItem value="reviews">Ulasan terbanyak</SelectItem>
              <SelectItem value="priceAsc">Harga termurah</SelectItem>
              <SelectItem value="priceDesc">Harga tertinggi</SelectItem>
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant={verifiedOnly ? "default" : "outline"}
            size="sm"
            onClick={() => setVerifiedOnly((v) => !v)}
            className="gap-1.5"
            aria-pressed={verifiedOnly}
          >
            <BadgeCheck className="size-4" />
            Terverifikasi
          </Button>
        </div>
      </div>

      <p className="text-sm text-muted-foreground">
        Menampilkan <span className="font-medium text-foreground">{results.length}</span> fotografer
      </p>

      {results.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
          Tidak ada fotografer yang cocok dengan filter. Coba ubah pencarian.
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {results.map((k) => (
            <KamekoCard key={k.id} k={k} />
          ))}
        </div>
      )}
    </div>
  );
}

function KamekoCard({ k }: { k: Kameko }) {
  return (
    <Card className="h-full transition-shadow hover:shadow-md">
      <CardContent className="flex gap-4 p-5">
        <Avatar className="size-14 shrink-0 text-sm">
          {k.avatarUrl ? (
            <AvatarImage src={k.avatarUrl} alt={k.name} className="object-cover" />
          ) : null}
          <AvatarFallback
            className={`bg-gradient-to-br ${k.avatarGradient} font-semibold text-white`}
          >
            {initials(k.name)}
          </AvatarFallback>
        </Avatar>

        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <h3 className="font-semibold leading-tight flex items-center gap-1.5">
              <Link
                href={`/profil/kameko/${k.id}`}
                className="-my-1 inline-flex min-h-9 items-center py-1 hover:underline"
              >
                {k.name}
              </Link>
              {k.promoted && (
                <Badge variant="secondary" className="gap-1 text-[11px]">
                  <Sparkles className="size-3" aria-hidden="true" /> Dipromosikan
                </Badge>
              )}
            </h3>
            <p className="text-xs text-muted-foreground">
              {k.handle} · {k.city}
            </p>
          </div>

          <p className="line-clamp-2 text-sm text-muted-foreground">{k.bio}</p>

          <div className="flex flex-wrap gap-1.5">
            {k.styles.slice(0, 3).map((s) => (
              <Badge key={s} variant="outline" className="text-[11px]">
                {s}
              </Badge>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1 text-sm">
              <Star className="size-4 fill-amber-400 text-amber-400" aria-hidden="true" />
              <span className="font-medium">{k.rating}</span>
              <span className="text-muted-foreground">({k.reviewCount})</span>
              {k.verified && (
                <BadgeCheck className="ml-1 size-4 text-primary" aria-label="Terverifikasi" />
              )}
            </div>
            {k.priceFrom > 0 ? (
              <span className="text-sm text-muted-foreground">
                Mulai{" "}
                <span className="font-medium text-foreground">{formatRupiah(k.priceFrom)}</span>
              </span>
            ) : null}
          </div>

          <div className="grid gap-2 pt-1 sm:grid-cols-2">
            <Button asChild variant="outline" className="w-full">
              <Link href={`/profil/kameko/${k.id}`}>Lihat profil</Link>
            </Button>
            <Button asChild className="w-full">
              <Link href={`/booking/kameko/${k.id}`}>Booking</Link>
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
