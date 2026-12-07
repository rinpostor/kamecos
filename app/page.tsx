import { Suspense } from "react";

import { Hero } from "@/components/home/hero";
import { WhyKamecos } from "@/components/home/why-kamecos";
import { Testimonials } from "@/components/home/testimonials";
import { FeaturedCosplayers } from "@/components/home/featured-cosplayers";
import { FeaturedKamekos } from "@/components/home/featured-kamekos";
import { Gallery } from "@/components/home/gallery";
import { HowItWorks } from "@/components/home/how-it-works";
import { Packages } from "@/components/home/packages";
import { Parallax } from "@/components/home/use-parallax";

export default function Home() {
  return (
    <div className="home-neon overflow-x-clip">
      <Hero />
      <Parallax depth={0.6} id="mengapa" className="overflow-hidden">
        <WhyKamecos />
      </Parallax>
      <Parallax depth={0.8} id="cosplayer" className="overflow-hidden">
        <FeaturedCosplayers />
      </Parallax>
      {/*
        FeaturedKamekos membaca data per-request (connection() + query Supabase),
        jadi wajib di balik <Suspense>.
      */}
      <Parallax depth={0.8} id="kameko" className="overflow-hidden">
        <Suspense
          fallback={
            <section className="bg-muted/40 py-16 sm:py-20">
              <div className="mx-auto max-w-6xl px-4 sm:px-6">
                <div className="mb-10 text-center">
                  <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Fotografer Unggulan</h2>
                  <p className="mt-2 text-sm text-muted-foreground">Memuat fotografer&hellip;</p>
                </div>
              </div>
            </section>
          }
        >
          <FeaturedKamekos />
        </Suspense>
      </Parallax>
      <Parallax depth={1} id="galeri" className="overflow-hidden">
        <Gallery />
      </Parallax>
      <Parallax depth={0.6} id="testimoni" className="overflow-hidden">
        <Testimonials />
      </Parallax>
      <Parallax depth={0.7} id="cara-kerja" className="overflow-hidden">
        <HowItWorks />
      </Parallax>
      {/*
        Packages membaca database, jadi dibungkus Suspense.
      */}
      <Parallax depth={0.9} id="paket" className="overflow-hidden">
        <Suspense
          fallback={
            <section className="py-16 text-center text-sm text-muted-foreground">
              Memuat paket&hellip;
            </section>
          }
        >
          <Packages />
        </Suspense>
      </Parallax>
    </div>
  );
}
