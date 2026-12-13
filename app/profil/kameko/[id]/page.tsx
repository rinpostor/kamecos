import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { BadgeCheck, ChevronLeft, MapPin, Star } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ProfileSkeleton } from "@/components/profile/profile-skeleton";
import { fetchKamekoById } from "@/lib/data";
import { formatRupiah, initials } from "@/lib/format";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * Booking yang berangkat dari slot promosi membawa ?src=promoted.
 * Atribusinya tidak bisa dibaca server (kameko yang dipromosikan berasal dari
 * placement, bukan tautan publik), jadi sumbernya diteruskan ke form booking
 * agar tercatat saat booking dibuat.
 */
function bookingHref(kamekoId: string, source?: string) {
  const base = `/booking/kameko/${kamekoId}`;
  return source === "promoted" ? `${base}?src=promoted` : base;
}

async function resolveKameko(id: string) {
  return fetchKamekoById(id);
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  await connection();
  const { id } = await params;
  const kameko = await resolveKameko(id);
  if (!kameko) return { title: "Fotografer tidak ditemukan" };
  const title = `${kameko.name} — Fotografer`;
  const description = kameko.bio || `Profil fotografer cosplay ${kameko.name} di Kamecos.`;
  const image = kameko.avatarUrl;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "profile",
      ...(image ? { images: [{ url: image }] } : {}),
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title,
      description,
      ...(image ? { images: [image] } : {}),
    },
  };
}

async function KamekoProfileContent({
  k,
  searchParams,
}: PageProps & { k: NonNullable<Awaited<ReturnType<typeof resolveKameko>>> }) {
  await connection();
  const sp = (await searchParams) ?? {};
  const src = Array.isArray(sp.src) ? sp.src[0] : sp.src;

  const packages = k.packages ?? [];
  const reviews = k.reviews ?? [];
  const portfolio = k.portfolio ?? [];
  const priceFrom =
    packages.length > 0 ? Math.min(...packages.map((p) => p.price)) : k.priceFrom;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="mb-6">
        <Button variant="ghost" size="sm" asChild className="-ml-2 gap-1">
          <Link href="/kameko">
            <ChevronLeft className="size-4" /> Kembali ke jelajah fotografer
          </Link>
        </Button>
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="space-y-8">
          <Card>
            <CardContent className="p-6 sm:p-8">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
                <Avatar className="size-24 shrink-0 text-xl">
                  {k.avatarUrl ? (
                    <AvatarImage src={k.avatarUrl} alt={k.name} className="object-cover" />
                  ) : null}
                  <AvatarFallback
                    className={`bg-gradient-to-br ${k.avatarGradient || "from-violet-500 to-indigo-600"} font-semibold text-white`}
                  >
                    {initials(k.name)}
                  </AvatarFallback>
                </Avatar>

                <div className="min-w-0 flex-1 space-y-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{k.name}</h1>
                      {k.verified && (
                        <Badge variant="secondary" className="gap-1">
                          <BadgeCheck className="size-3.5" /> Terverifikasi
                        </Badge>
                      )}
                      {k.promoted ? <Badge variant="secondary">Dipromosikan</Badge> : null}
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                      <span>{k.handle}</span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="size-3.5" /> {k.city}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <span className="inline-flex items-center gap-1">
                      <Star className="size-4 fill-amber-400 text-amber-400" aria-hidden="true" />
                      <span className="font-medium">{k.rating}</span>
                      <span className="text-muted-foreground">({k.reviewCount} ulasan)</span>
                    </span>
                    <span className="text-muted-foreground">
                      Mulai <span className="font-medium text-foreground">{formatRupiah(priceFrom)}</span>
                    </span>
                  </div>

                  {k.styles?.length ? (
                    <div className="flex flex-wrap gap-2">
                      {k.styles.map((s) => (
                        <Badge key={s} variant="outline">
                          {s}
                        </Badge>
                      ))}
                    </div>
                  ) : null}

                  <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">{k.bio}</p>

                  <div className="pt-1 lg:hidden">
                    <Button asChild>
                      <Link href={bookingHref(k.id, src)}>Booking sesi</Link>
                    </Button>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {portfolio.length > 0 ? (
            <section aria-labelledby="portfolio-heading" className="space-y-4">
              <h2 id="portfolio-heading" className="text-xl font-semibold tracking-tight">
                Portofolio
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {portfolio.map((item) => (
                  <figure key={item.id} className="overflow-hidden rounded-xl border bg-muted/30">
                    {item.imageUrl ? (
                      // Pola repo: <img> biasa (lihat components/dashboard/kameko/portfolio-tab.tsx)
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        className="aspect-[4/5] w-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <div
                        className={`aspect-[4/5] bg-gradient-to-br ${item.gradient || "from-slate-300 to-slate-500"}`}
                        aria-hidden="true"
                      />
                    )}
                    <figcaption className="p-3">
                      <p className="font-medium leading-tight">{item.title}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {item.cosplayerName}
                        {item.genre ? ` · ${item.genre}` : ""}
                      </p>
                      {item.description ? (
                        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{item.description}</p>
                      ) : null}
                    </figcaption>
                  </figure>
                ))}
              </div>
            </section>
          ) : null}

          <section aria-labelledby="paket-heading" className="space-y-4">
            <h2 id="paket-heading" className="text-xl font-semibold tracking-tight">
              Paket & Harga
            </h2>
            {packages.length === 0 ? (
              <div className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
                Belum ada paket yang tersedia saat ini.
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {packages.map((pkg) => (
                  <Card key={pkg.id} className="h-full">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base">{pkg.name}</CardTitle>
                      <p className="text-sm font-semibold text-primary">{formatRupiah(pkg.price)}</p>
                    </CardHeader>
                    <CardContent className="space-y-3 pt-0">
                      <p className="text-sm text-muted-foreground">{pkg.desc}</p>
                      {pkg.features?.length ? (
                        <ul className="list-inside list-disc space-y-1 text-sm text-muted-foreground">
                          {pkg.features.map((f) => (
                            <li key={f}>{f}</li>
                          ))}
                        </ul>
                      ) : null}
                      <Button asChild className="w-full" variant="outline">
                        <Link href={bookingHref(k.id, src)}>Pilih paket ini</Link>
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </section>

          <section aria-labelledby="ulasan-heading" className="space-y-4">
            <h2 id="ulasan-heading" className="text-xl font-semibold tracking-tight">
              Ulasan
            </h2>
            {reviews.length === 0 ? (
              <div className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
                Belum ada ulasan.
              </div>
            ) : (
              <div className="space-y-4">
                {reviews.map((r) => (
                  <Card key={r.id}>
                    <CardContent className="p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-medium">{r.cosplayerName}</p>
                        <p className="text-xs text-muted-foreground">{r.date}</p>
                      </div>
                      <div className="mt-1 flex items-center gap-1 text-sm">
                        <Star className="size-4 fill-amber-400 text-amber-400" aria-hidden="true" />
                        <span className="font-medium">{r.rating}</span>
                      </div>
                      <p className="mt-2 text-sm text-muted-foreground">{r.comment}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </section>
        </section>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Mulai booking</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Pilih paket yang sesuai, lalu lanjutkan ke form booking untuk atur jadwal dan detail sesi.
              </p>
              <div className="text-sm">
                <span className="text-muted-foreground">Harga mulai </span>
                <span className="font-semibold text-foreground">{formatRupiah(priceFrom)}</span>
              </div>
              <Button asChild className="w-full">
                <Link href={bookingHref(k.id, src)}>Pilih paket & booking</Link>
              </Button>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}

/*
  Konsep: isi profil membaca data per-request. Keberadaan profil diputuskan
  SEBELUM boundary Suspense mana pun (await fetch di level page) supaya
  notFound() benar-benar menghasilkan HTTP 404, bukan 200 + UI 404 setelah
  streaming dimulai.
*/
export default async function KamekoProfilePage({ params, searchParams }: PageProps) {
  await connection();
  const { id } = await params;
  const k = await resolveKameko(id);
  if (!k) notFound();

  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
          <ProfileSkeleton label="Memuat profil fotografer..." />
        </div>
      }
    >
      <KamekoProfileContent k={k} params={params} searchParams={searchParams} />
    </Suspense>
  );
}
