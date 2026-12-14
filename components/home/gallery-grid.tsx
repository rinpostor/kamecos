"use client";

import { useCallback, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ImageLightbox, type LightboxPhoto } from "@/components/site/image-lightbox";
import type { GalleryItem } from "@/lib/seed";

const borderGradients = [
  "border-t-4 border-purple-400",
  "border-t-4 border-pink-400",
  "border-t-4 border-violet-400",
  "border-t-4 border-emerald-400",
  "border-t-4 border-amber-400",
  "border-t-4 border-pink-400",
];

const PAGE_SIZE = 8;

export function GalleryGrid({ items }: { items: GalleryItem[] }) {
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [index, setIndex] = useState<number | null>(null);
  const shown = items.slice(0, visible);
  const allShown = shown.length >= items.length;

  const photos: LightboxPhoto[] = [];
  const photoIndex = new Map<string, number>();
  for (const item of shown) {
    if (!item.imageUrl) continue;
    photoIndex.set(item.id, photos.length);
    photos.push({
      src: item.imageUrl,
      title: item.title,
      subtitle: item.cosplayerName,
      description: item.genre,
    });
  }

  const photoCount = photos.length;
  const close = useCallback(() => setIndex(null), []);
  const step = useCallback(
    (delta: number) => {
      setIndex((current) => {
        if (current === null || photoCount === 0) return current;
        return (current + delta + photoCount) % photoCount;
      });
    },
    [photoCount],
  );

  return (
    <div>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {shown.map((g, i) => {
          const clickable = Boolean(g.imageUrl);
          const figure = (
            <figure
              className={`plx-rise relative h-full aspect-[3/4] overflow-hidden rounded-2xl border border-pink-300/30 ${borderGradients[i % borderGradients.length]} transition-all group-hover:border-primary/50 group-hover:shadow-lg group-hover:shadow-black/40`}
            >
              {g.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- URL dinamis (signed/blob), next/image tidak dipakai
                <img
                  src={g.imageUrl}
                  alt={g.title}
                  className="aspect-[3/4] w-full h-full object-cover transition-transform group-hover:scale-105"
                  loading="lazy"
                />
              ) : null}
              <div className="absolute inset-0 bg-black/40 opacity-0 transition-opacity group-hover:opacity-100 flex items-center justify-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-pink-500/20 border border-pink-300/40 text-pink-200 shadow-lg">
                  <span className="text-sm">🔍</span>
                </div>
              </div>
              <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-4 text-left text-white">
                <p className="font-bold leading-tight">{g.title}</p>
                <p className="text-sm opacity-90">{g.cosplayerName}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Badge
                    variant="secondary"
                    className="bg-white/10 border-white/20 text-white hover:bg-white/20"
                  >
                    {g.genre}
                  </Badge>
                  <Badge variant="outline" className="text-[10px] border-white/30 text-white">
                    Cosplay Photo
                  </Badge>
                </div>
              </figcaption>
            </figure>
          );

          return clickable ? (
            <button
              key={g.id}
              type="button"
              onClick={() => setIndex(photoIndex.get(g.id) ?? 0)}
              aria-label={`Perbesar foto ${g.title}`}
              className="group block rounded-2xl text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {figure}
            </button>
          ) : (
            <div key={g.id} className="group">
              {figure}
            </div>
          );
        })}
      </div>

      <p className="mt-6 text-center text-sm text-muted-foreground" aria-live="polite">
        Menampilkan {shown.length} dari {items.length} foto
      </p>

      {!allShown ? (
        <div className="mt-4 flex justify-center">
          <Button variant="outline" onClick={() => setVisible((n) => n + PAGE_SIZE)}>
            Muat lebih banyak
          </Button>
        </div>
      ) : null}

      {index !== null ? (
        <ImageLightbox photos={photos} index={index} onClose={close} onStep={step} />
      ) : null}
    </div>
  );
}
