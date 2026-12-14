"use client";

import { useCallback, useEffect, useRef, useState } from "react";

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
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const active = index === null ? null : items[index];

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

  useEffect(() => {
    if (index === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      if (event.key === "ArrowRight") step(1);
      if (event.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [index, close, step]);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item, itemIndex) => {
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
              onClick={() => setIndex(itemIndex)}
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

      {active ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Foto ${active.title}`}
          className="fixed inset-0 z-50 flex flex-col bg-black/85 backdrop-blur-sm"
          onClick={close}
        >
          <div className="flex shrink-0 items-center justify-between gap-3 px-4 py-3 text-white">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{active.title}</p>
              {active.subtitle ? (
                <p className="truncate text-xs text-white/70">{active.subtitle}</p>
              ) : null}
            </div>
            <button
              ref={closeRef}
              type="button"
              onClick={close}
              aria-label="Tutup foto"
              className="min-h-11 min-w-11 rounded-full bg-white/10 px-3 text-lg leading-none text-white transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              ✕
            </button>
          </div>

          <div className="relative flex min-h-0 flex-1 items-center justify-center px-4 pb-6">
            {items.length > 1 ? (
              <button
                type="button"
                aria-label="Foto sebelumnya"
                onClick={(event) => {
                  event.stopPropagation();
                  step(-1);
                }}
                className="absolute left-4 z-10 flex min-h-11 min-w-11 items-center justify-center rounded-full border border-white/25 bg-black/50 text-2xl text-white transition-colors hover:bg-black/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                ‹
              </button>
            ) : null}

            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={active.imageUrl ?? ""}
              alt={active.title}
              onClick={(event) => event.stopPropagation()}
              className="max-h-full max-w-full rounded-lg object-contain shadow-2xl"
            />

            {items.length > 1 ? (
              <button
                type="button"
                aria-label="Foto berikutnya"
                onClick={(event) => {
                  event.stopPropagation();
                  step(1);
                }}
                className="absolute right-4 z-10 flex min-h-11 min-w-11 items-center justify-center rounded-full border border-white/25 bg-black/50 text-2xl text-white transition-colors hover:bg-black/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                ›
              </button>
            ) : null}
          </div>

          <div className="shrink-0 px-4 pb-6 pt-2 text-center text-xs text-white/70">
            {index !== null ? `${index + 1} / ${items.length} · ` : ""}
            Klik di luar foto atau tekan Esc untuk menutup
          </div>
        </div>
      ) : null}
    </>
  );
}
