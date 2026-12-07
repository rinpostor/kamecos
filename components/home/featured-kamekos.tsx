import Link from "next/link";
import { connection } from "next/server";
import { Star, BadgeCheck, Camera } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getFeaturedKamekos } from "@/lib/data";
import { formatRupiah, initials } from "@/lib/format";

export async function FeaturedKamekos() {
  // cacheComponents: baca data per-request secara eksplisit; pemanggil wajib
  // membungkus komponen ini dengan <Suspense> agar static shell tidak diblokir.
  await connection();
  const list = await getFeaturedKamekos(4);

  return (
    <div className="py-20 sm:py-24 border-y border-border/60">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mb-12 text-center">
          <div className="flex items-center justify-center gap-2 mb-4">
            <div className="h-10 w-10 rounded-full bg-gradient-to-r from-purple-500 to-blue-500 text-white border border-purple-400/40 flex items-center justify-center">
              <Camera className="h-5 w-5" />
            </div>
            <h2 className="text-3xl font-bold tracking-tight">Fotografer Unggulan</h2>
          </div>
          <p className="text-muted-foreground">
            Fotografer cosplay (Kameko) terverifikasi yang mengabadikan karakter favoritmu dengan presisi dan kreativitas.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {list.map((k) => (
            <Card key={k.id} className="plx-rise transition-shadow hover:shadow-xl hover:shadow-purple-900/30 border border-purple-400/30">
              <CardContent className="flex flex-col items-center gap-4 p-6 text-center">
                <div className="relative">
                  <Avatar className="size-20 text-xl">
                    {k.avatarUrl ? (
                      <AvatarImage src={k.avatarUrl} alt={k.name} className="object-cover" />
                    ) : null}
                    <AvatarFallback
                      className={`bg-gradient-to-br ${k.avatarGradient} font-bold text-white`}
                    >
                      {initials(k.name)}
                    </AvatarFallback>
                  </Avatar>
                  {k.verified && (
                    <div className="absolute bottom-0 right-0 h-8 w-8 bg-white rounded-full flex items-center justify-center shadow-sm border-2 border-white">
                      <BadgeCheck className="size-4 text-primary" aria-label="Terverifikasi" />
                    </div>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-center gap-1.5">
                    <h3 className="font-bold leading-none">{k.name}</h3>
                    {k.promoted ? <Badge variant="secondary">Dipromosikan</Badge> : null}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {k.handle} · {k.city}
                  </p>
                </div>

                <div className="flex flex-wrap justify-center gap-2">
                  {k.styles.slice(0, 2).map((s) => (
                    <Badge key={s} variant="outline" className="text-[11px] border-purple-400/40 text-purple-300">
                      {s}
                    </Badge>
                  ))}
                </div>

                <div className="flex items-center gap-1 text-sm mt-3">
                  <Star className="size-4 fill-amber-400 text-amber-400" aria-hidden="true" />
                  <span className="font-bold">{k.rating}</span>
                  <span className="text-muted-foreground">({k.reviewCount} ulasan)</span>
                </div>

                {k.priceFrom > 0 ? (
                  <p className="mt-2 text-sm">
                    Mulai{" "}
                    <span className="font-bold text-foreground">{formatRupiah(k.priceFrom)}</span>
                  </p>
                ) : null}

                <div className="mt-4 grid w-full gap-2">
                  <Button asChild size="sm" className="w-full bg-gradient-to-r from-purple-500 to-blue-500 text-white hover:from-purple-400 hover:to-blue-400 shadow-lg shadow-purple-500/20">
                    <Link href={`/profil/kameko/${k.id}`}>Lihat profil</Link>
                  </Button>
                  <Button asChild size="sm" variant="outline" className="w-full border-purple-400/40 text-purple-200 hover:border-purple-300 hover:bg-purple-500/10">
                    <Link href={`/booking/kameko/${k.id}`}>Booking</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
