"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { BadgeCheck, Sparkles } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { initials } from "@/lib/format";

export type PromotedSlot = {
  id: string;
  name: string;
  handle: string | null;
  city: string | null;
  bio: string | null;
  avatarUrl: string | null;
  rating: number;
  reviewCount: number;
  styles: string[];
  verified: boolean;
};

type Props = {
  slot: PromotedSlot;
  placement: "discovery" | "home";
};

/**
 * Slot berlabel "Dipromosikan". Sengaja dipisahkan dari grid organik:
 * pemanggil mengeluarkan kameko ini dari hasil organik, sehingga urutan
 * rating/pencarian tidak berubah sama sekali oleh promosi.
 *
 * Impresi dicatat sekali per mount, klik profil dicatat saat link profil
 * dibuka — dua angka itulah dasar ROI yang ditampilkan di dashboard kameko.
 */
export function PromotedKamekoCard({ slot, placement }: Props) {
  const logged = useRef(false);

  useEffect(() => {
    if (logged.current) return;
    logged.current = true;
    void fetch("/api/promotion/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kamekoId: slot.id, eventType: "impression", placement }),
      keepalive: true,
    }).catch(() => {});
  }, [slot.id, placement]);

  function trackClick() {
    void fetch("/api/promotion/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kamekoId: slot.id, eventType: "profile_click", placement }),
      keepalive: true,
    }).catch(() => {});
  }

  return (
    <section aria-labelledby="promoted-heading" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2
          id="promoted-heading"
          className="inline-flex items-center gap-1.5 text-sm font-semibold"
        >
          <Sparkles className="size-4 text-primary" aria-hidden="true" />
          Dipromosikan
        </h2>
        <span className="text-xs text-muted-foreground">
          Slot berbayar · urutan pencarian tetap organik
        </span>
      </div>

      <Card className="border-primary/30 bg-gradient-to-r from-white/90 to-blue-50/50">
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
          <Avatar className="size-14 shrink-0 text-sm">
            {slot.avatarUrl ? (
              <AvatarImage src={slot.avatarUrl} alt={slot.name} className="object-cover" />
            ) : null}
            <AvatarFallback className="bg-gradient-to-br from-blue-500 font-semibold text-blue-900">
              {initials(slot.name)}
            </AvatarFallback>
          </Avatar>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/profil/kameko/${slot.id}?src=promoted`}
                onClick={trackClick}
                className="font-semibold leading-tight underline-offset-4 hover:underline"
              >
                {slot.name}
              </Link>
              <Badge variant="secondary" className="gap-1 text-[11px]">
                <Sparkles className="size-3" aria-hidden="true" /> Dipromosikan
              </Badge>
              {slot.verified ? (
                <Badge variant="outline" className="gap-1 text-[11px]">
                  <BadgeCheck className="size-3" aria-hidden="true" /> Terverifikasi
                </Badge>
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground">
              {[slot.handle, slot.city].filter(Boolean).join(" · ")}
            </p>
            {slot.bio ? (
              <p className="line-clamp-2 text-sm text-muted-foreground">{slot.bio}</p>
            ) : null}
            <p className="text-sm">
              <span className="font-medium">{slot.rating}</span>
              <span className="text-muted-foreground"> · {slot.reviewCount} ulasan</span>
            </p>
          </div>

          <Link
            href={`/profil/kameko/${slot.id}?src=promoted`}
            onClick={trackClick}
            className="inline-flex shrink-0 items-center justify-center rounded-md border border-input px-4 py-2 text-sm font-medium transition-colors hover:bg-accent"
          >
            Lihat profil
          </Link>
        </CardContent>
      </Card>
    </section>
  );
}
