"use client";

import { useEffect, useRef } from "react";

export type LightboxPhoto = {
  src: string;
  title: string;
  subtitle?: string | null;
  description?: string | null;
};

/**
 * Penampil foto besar. Dipakai galeri beranda dan portofolio profil.
 * Klik di luar foto, tombol ✕, atau Esc untuk menutup; panah untuk pindah.
 */
export function ImageLightbox({
  photos,
  index,
  onClose,
  onStep,
}: {
  photos: LightboxPhoto[];
  index: number;
  onClose: () => void;
  onStep: (delta: number) => void;
}) {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const active = photos[index];

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") onStep(1);
      if (event.key === "ArrowLeft") onStep(-1);
    };
    window.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose, onStep]);

  if (!active) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Foto ${active.title}`}
      className="fixed inset-0 z-50 flex flex-col bg-black/85 backdrop-blur-sm"
      onClick={onClose}
    >
      <div className="flex shrink-0 items-center justify-between gap-3 px-4 py-3 text-white">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{active.title}</p>
          {active.subtitle ? <p className="truncate text-xs text-white/70">{active.subtitle}</p> : null}
        </div>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Tutup foto"
          className="min-h-11 min-w-11 rounded-full bg-white/10 px-3 text-lg leading-none text-white transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          ✕
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center px-4 pb-6">
        {photos.length > 1 ? (
          <button
            type="button"
            aria-label="Foto sebelumnya"
            onClick={(event) => {
              event.stopPropagation();
              onStep(-1);
            }}
            className="absolute left-4 z-10 flex min-h-11 min-w-11 items-center justify-center rounded-full border border-white/25 bg-black/50 text-2xl text-white transition-colors hover:bg-black/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            ‹
          </button>
        ) : null}

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={active.src}
          alt={active.title}
          onClick={(event) => event.stopPropagation()}
          className="max-h-full max-w-full rounded-lg object-contain shadow-2xl"
        />

        {photos.length > 1 ? (
          <button
            type="button"
            aria-label="Foto berikutnya"
            onClick={(event) => {
              event.stopPropagation();
              onStep(1);
            }}
            className="absolute right-4 z-10 flex min-h-11 min-w-11 items-center justify-center rounded-full border border-white/25 bg-black/50 text-2xl text-white transition-colors hover:bg-black/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            ›
          </button>
        ) : null}
      </div>

      <div className="shrink-0 px-4 pb-6 pt-2 text-center text-xs text-white/70">
        {index + 1} / {photos.length} · Klik di luar foto atau tekan Esc untuk menutup
      </div>
    </div>
  );
}
