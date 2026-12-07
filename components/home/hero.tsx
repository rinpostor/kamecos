"use client";

import Image from "next/image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sparkles, Camera, User, Palette, Star } from "lucide-react";
import { useParallax } from "./use-parallax";

const HERO_IMAGES = {
  left: "/images/hero-cosplayer-neon.webp",
  right: "/images/hero-kameko-neon.webp",
};

function HeroSideImage({ side, label }: { side: "left" | "right"; label: string }) {
  return (
    <div
      className={`pointer-events-none absolute z-0 ${
        side === "left"
          ? "left-4 top-4 -rotate-6 sm:left-0 sm:top-1/2 sm:-translate-y-1/2 lg:left-6 lg:-rotate-4"
          : "right-4 top-4 rotate-6 sm:right-0 sm:top-1/2 sm:-translate-y-1/2 lg:right-6 lg:rotate-4"
      }`}
    >
      <div className="plx-layer relative size-28 overflow-hidden rounded-[2rem] border-4 border-purple-400/40 shadow-2xl shadow-purple-900/60 sm:size-60 lg:size-72">
        <Image
          src={HERO_IMAGES[side]}
          alt={label}
          fill
          sizes="(max-width: 1024px) 220px, 288px"
          className="object-cover"
          priority
        />
        <div className="absolute inset-0 bg-gradient-to-t from-purple-950/40 via-transparent to-transparent" />
        <span className="hero-chip">
          <Star className="size-3 fill-amber-400 text-amber-400" aria-hidden="true" />
          {label}
        </span>
      </div>
    </div>
  );
}

export function Hero() {
  const ref = useParallax<HTMLElement>();

  return (
    <section
      ref={ref}
      className="hero-shell relative isolate flex min-h-[100svh] items-center overflow-hidden py-24 sm:py-28 lg:py-32"
    >
      {/* Layer paling belakang: wallpaper neon, bergerak paling lambat. */}
      <div className="hero-bleed plx-layer" style={{ ["--depth" as string]: 0.35 }}>
        <Image
          src="/images/hero-bg-neon.webp"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover"
        />
      </div>
      <div className="hero-veil" />

      {/* Karakter di sisi kiri/kanan, kecepatan sedang. */}
      <HeroSideImage side="left" label="Cosplayer" />
      <HeroSideImage side="right" label="Kameko" />

      <div className="plx-rise relative z-10 mx-auto flex max-w-3xl flex-col items-center gap-6 px-4 pt-32 text-center sm:pt-0">
        <Badge variant="secondary" className="gap-1.5 border border-purple-400/40 bg-purple-500/10 px-3 py-1 text-purple-200 backdrop-blur-sm">
          <Sparkles className="h-3.5 w-3.5" />
          Komunitas Cosplay & Kameko Indonesia
        </Badge>

        <h1 className="max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl md:text-6xl">
          Abadikan Karakter Terbaikmu Bersama{" "}
          <span className="neon-title">Kameko Pilihan</span>
        </h1>

        <p className="max-w-2xl text-base text-purple-100/80 md:text-lg">
          Platform booking khusus cosplayer dan fotografer cosplay (kameko). Cari
          fotografer sesuai karakter yang kamu cosplay, booking paket dengan harga
          seragam, dan bayar aman tanpa DP.
        </p>

        <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Button
            size="lg"
            asChild
            className="w-full bg-gradient-to-r from-purple-500 to-blue-500 text-white shadow-lg shadow-purple-500/30 hover:from-purple-400 hover:to-blue-400 sm:w-auto"
          >
            <a href="#kameko">
              <Camera className="mr-2 h-4 w-4" /> Jelajahi Fotografer Cosplay
            </a>
          </Button>
          <Button
            size="lg"
            variant="outline"
            asChild
            className="w-full border-purple-400/50 bg-purple-500/10 text-purple-100 hover:border-purple-300 hover:bg-purple-500/20 sm:w-auto"
          >
            <a href="#paket">
              <Palette className="mr-2 h-4 w-4" /> Lihat Paket & Harga
            </a>
          </Button>
        </div>

        {/* Decorative stat row */}
        <div className="plx-drift mt-12 flex flex-col items-center justify-center gap-8 text-sm sm:flex-row" style={{ ["--depth" as string]: 0.6 }}>
          <div className="flex items-center gap-3 rounded-xl border border-purple-400/30 bg-purple-950/40 px-4 py-2 backdrop-blur-sm">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-r from-purple-500 to-blue-500 text-white">
              <User className="h-4 w-4" />
            </div>
            <div className="text-left">
              <p className="text-xs font-semibold text-foreground">Untuk Cosplayer</p>
              <p className="text-xs text-muted-foreground">Temukan kameko sesuai karaktermu</p>
            </div>
          </div>
          <div className="hidden h-4 w-px bg-purple-400/40 sm:block" />
          <div className="flex items-center gap-3 rounded-xl border border-purple-400/30 bg-purple-950/40 px-4 py-2 backdrop-blur-sm">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-r from-blue-500 to-purple-500 text-white">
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
