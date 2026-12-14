"use client";

import { useCallback, useState } from "react";

import { ImageLightbox, type LightboxPhoto } from "@/components/site/image-lightbox";

export type PortfolioGalleryItem = {
  id: string;
  title: string;
  subtitle?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  gradient?: string | null;
};

/**
 * Grid portofolio dengan penampil foto besar (lightbox).
 * Klik foto untuk memperbesar, panah kiri/kanan untuk pindah, Esc untuk tutup.
 * Tanpa dependency tambahan; memakai <img> biasa seperti pola repo.
 */
export function PortfolioGallery({ items }: { items: PortfolioGalleryItem[] }) {
  const [index, setIndex] = useState<number | null>(null);

  const close = useCallback(() => setIndex(null), []);
  const step = useCallback(
    (delta: number) => {
      setIndex((current) => {
        if (current === null) return current;
        return (current + delta + items.length) % items.length;
      });
    },
    [items.length],
  );

  const photos: LightboxPhoto[] = [];
  const photoIndex = new Map<string, number>();
  for (const item of items) {
    if (!item.imageUrl) continue;
    photoIndex.set(item.id, photos.length);
    photos.push({
      src: item.imageUrl,
      title: item.title,
      subtitle: item.subtitle,
      description: item.description,
    });
  }

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => {
          const clickable = Boolean(item.imageUrl);
          const figure = (
            <figure className="h-full overflow-hidden rounded-xl border bg-muted/30 transition-shadow group-hover:shadow-md">
              <div className="relative">
                {item.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    className="aspect-[4/5] w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    loading="lazy"
                  />
                ) : (
                  <div
                    className={`aspect-[4/5] bg-gradient-to-br ${item.gradient || "from-slate-300 to-slate-500"}`}
                    aria-hidden="true"
                  />
                )}
                {clickable ? (
                  <span className="pointer-events-none absolute right-2 top-2 rounded-md bg-black/60 px-2 py-1 text-[11px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100">
                    Perbesar
                  </span>
                ) : null}
              </div>
              <figcaption className="p-3">
                <p className="font-medium leading-tight">{item.title}</p>
                {item.subtitle ? (
                  <p className="mt-0.5 text-xs text-muted-foreground">{item.subtitle}</p>
                ) : null}
                {item.description ? (
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{item.description}</p>
                ) : null}
              </figcaption>
            </figure>
          );

          return clickable ? (
            <button
              key={item.id}
              type="button"
              onClick={() => setIndex(photoIndex.get(item.id) ?? 0)}
              aria-label={`Perbesar foto ${item.title}`}
              className="group block h-full w-full rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {figure}
            </button>
          ) : (
            <div key={item.id}>{figure}</div>
          );
        })}
      </div>

      {index !== null ? (
        <ImageLightbox photos={photos} index={index} onClose={close} onStep={step} />
      ) : null}
    </>
  );
}
