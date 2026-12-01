import Image from "next/image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sparkles, Camera, User, Palette, Star } from "lucide-react";

const HERO_IMAGES = {
  left: "/images/hero-cosplayer.png",
  right: "/images/hero-kameko.png",
};

function HeroSideImage({ side, label }: { side: "left" | "right"; label: string }) {
  return (
    <div
      className={`pointer-events-none absolute z-0 ${
        side === "left"
          ? "left-4 top-4 -rotate-6 sm:left-0 sm:top-1/2 sm:-translate-y-1/2 lg:left-4 lg:-rotate-4 xl:left-4"
          : "right-4 top-4 rotate-6 sm:right-0 sm:top-1/2 sm:-translate-y-1/2 lg:right-4 lg:rotate-4 xl:right-4"
      }`}
    >
      <div className={`relative size-24 sm:size-60 lg:size-72 overflow-hidden rounded-[2rem] border-8 border-white shadow-2xl shadow-purple-200/60 xl:size-72`}>
        <Image
          src={HERO_IMAGES[side === "left" ? "left" : "right"]}
          alt={label}
          fill
          sizes="(max-width: 1024px) 200px, 288px"
          className="object-cover"
          priority
        />
        <div className="absolute inset-0 bg-gradient-to-t from-purple-900/20 via-transparent to-transparent" />
        <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-purple-700 shadow-sm">
          <Star className="size-3 fill-amber-400 text-amber-400" aria-hidden="true" />
          {label}
        </span>
      </div>
    </div>
  );
}

export function Hero() {
  return (
    <section className="relative overflow-hidden py-24 sm:py-28 lg:py-32 pb-20 sm:pb-0">
      {/* Gambar asli dari public/images */}
      <HeroSideImage side="left" label="Cosplayer" />
      <HeroSideImage side="right" label="Kameko" />

      <div className="relative z-10 mx-auto max-w-3xl flex flex-col items-center gap-6 px-4 text-center pt-32 sm:pt-0">
        <Badge variant="secondary" className="gap-1.5 px-3 py-1 border border-purple-200/50 bg-purple-50/50">
          <Sparkles className="h-3.5 w-3.5" />
          Komunitas Cosplay & Kameko Indonesia
        </Badge>

        <h1 className="max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl md:text-6xl text-foreground">
          Abadikan Karakter Terbaikmu Bersama{" "}
          <span className="text-primary bg-gradient-to-r from-purple-500 to-blue-500 bg-clip-text text-transparent">
            Kameko Pilihan
          </span>
        </h1>

        <p className="max-w-2xl text-base text-muted-foreground md:text-lg">
          Platform booking khusus cosplayer dan fotografer cosplay (kameko). Cari
          fotografer sesuai karakter yang kamu cosplay, booking paket dengan harga
          seragam, dan bayar aman tanpa DP.
        </p>

        <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Button size="lg" asChild className="w-full sm:w-auto bg-gradient-to-r from-white to-blue-200 hover:bg-blue-200/90 shadow-lg shadow-primary/20">
            <a href="#kameko">
              <Camera className="h-4 w-4 mr-2" /> Jelajahi Fotografer Cosplay
            </a>
          </Button>
          <Button size="lg" variant="outline" asChild className="w-full sm:w-auto border-blue-200 hover:border-blue-300 hover:from-white hover:to-blue-100">
            <a href="#paket">
              <Palette className="h-4 w-4 mr-2" /> Lihat Paket & Harga
            </a>
          </Button>
        </div>

        {/* Decorative stat row */}
        <div className="mt-12 flex flex-col sm:flex-row items-center justify-center gap-8 text-sm">
          <div className="flex items-center gap-3 px-4 py-2 rounded-xl border border-purple-100 bg-white/80 backdrop-blur-sm">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-r from-white to-blue-100 text-primary">
              <User className="h-4 w-4" />
            </div>
            <div className="text-left">
              <p className="text-xs font-semibold text-foreground">Untuk Cosplayer</p>
              <p className="text-xs text-muted-foreground">Temukan kameko sesuai karaktermu</p>
            </div>
          </div>
          <div className="h-4 w-px bg-purple-200 hidden sm:block" />
          <div className="flex items-center gap-3 px-4 py-2 rounded-xl border border-purple-100 bg-white/80 backdrop-blur-sm">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-r from-white to-blue-100 text-primary">
              <Camera className="h-4 w-4" />
            </div>
            <div className="text-left">
              <p className="text-xs font-semibold text-foreground">Untuk Kameko</p>
              <p className="text-xs text-muted-foreground">Dapatkan booking sesi cosplay</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}