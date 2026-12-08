import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { ChevronLeft, MapPin } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ProfileSkeleton } from "@/components/profile/profile-skeleton";
import { fetchCosplayerById } from "@/lib/data";
import { initials } from "@/lib/format";

type PageProps = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  await connection();
  const { id } = await params;
  const c = await fetchCosplayerById(id);
  if (!c) return { title: "Cosplayer tidak ditemukan" };
  const title = `${c.name} — Cosplayer`;
  const description = c.bio || `Profil cosplayer ${c.name} di Kamecos.`;
  const image = c.avatarUrl;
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

async function CosplayerProfileContent({
  c,
}: {
  c: NonNullable<Awaited<ReturnType<typeof fetchCosplayerById>>>;
}) {
  await connection();

  const genres = c.genres?.length ? c.genres : c.genre ? [c.genre] : [];
  const gallery = c.gallery ?? [];

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="mb-6">
        <Button variant="ghost" size="sm" asChild className="-ml-2 gap-1">
          <Link href="/cosplayer">
            <ChevronLeft className="size-4" /> Kembali ke jelajah cosplayer
          </Link>
        </Button>
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="space-y-8">
          <Card>
            <CardContent className="p-6 sm:p-8">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
                <Avatar className="size-24 shrink-0 text-xl">
                  {c.avatarUrl ? (
                    <AvatarImage src={c.avatarUrl} alt={c.name} className="object-cover" />
                  ) : null}
                  <AvatarFallback
                    className={`bg-gradient-to-br ${c.avatarGradient || "from-pink-400 to-violet-500"} font-semibold text-white`}
                  >
                    {initials(c.name)}
                  </AvatarFallback>
                </Avatar>

                <div className="min-w-0 flex-1 space-y-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{c.name}</h1>
                      {c.promoted ? <Badge variant="secondary">Dipromosikan</Badge> : null}
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                      <span>{c.handle}</span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="size-3.5" /> {c.city}
                      </span>
                    </p>
                  </div>

                  {genres.length ? (
                    <div className="flex flex-wrap gap-2">
                      {genres.map((g) => (
                        <Badge key={g} variant="outline">
                          {g}
                        </Badge>
                      ))}
                    </div>
                  ) : null}

                  <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">{c.bio}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <section aria-labelledby="galeri-cosplayer-heading" className="space-y-4">
            <h2 id="galeri-cosplayer-heading" className="text-xl font-semibold tracking-tight">
              Portofolio & Galeri
            </h2>
            {gallery.length === 0 ? (
              <div className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
                Belum ada item galeri yang ditampilkan.
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {gallery.map((item) => (
                  <figure key={item.id} className="overflow-hidden rounded-xl border bg-muted/30">
                    {item.imageUrl ? (
                      // Pola repo: <img> biasa (lihat components/dashboard/cosplayer/gallery-viewer.tsx)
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
                      <p className="mt-0.5 text-xs text-muted-foreground">{item.genre}</p>
                      {item.description ? (
                        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{item.description}</p>
                      ) : null}
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}
          </section>
        </section>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Kolaborasi</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Tertarik berkolaborasi atau memesan sesi foto? Jelajahi fotografer yang tersedia dan mulai booking.
              </p>
              <Button asChild className="w-full">
                <Link href="/kameko">Jelajahi fotografer</Link>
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
export default async function CosplayerProfilePage({ params }: PageProps) {
  await connection();
  const { id } = await params;
  const c = await fetchCosplayerById(id);
  if (!c) notFound();

  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
          <ProfileSkeleton label="Memuat profil cosplayer..." />
        </div>
      }
    >
      <CosplayerProfileContent c={c} />
    </Suspense>
  );
}
