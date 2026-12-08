"use client";

import {
  createElement,
  useEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react";

/*
  Parallax ringan tanpa dependency.
  Setiap <Parallax depth={..}> melacak posisi dirinya di viewport lalu
  menulis dua CSS variable pada elemennya:
    --p   : seberapa jauh elemen sudah lewat viewport (0 -> 1), dipakai buat
            translasi Y berlapis (makin besar depth, makin cepat bergerak).
    --vis : 0 -> 1 saat elemen masuk viewport, dipakai buat fade + rise.
  Layer di dalamnya memakai var(--p) via class .plx-layer / .plx-drift.
  Hormati prefers-reduced-motion: semuanya jadi statis.
*/
export function useParallax<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motionQuery.matches) return;

    let raf = 0;

    const tick = () => {
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      // 0 saat puncak elemen menyentuh dasar viewport, 1 saat dasar elemen
      // mencapai puncak viewport.
      const total = rect.height + vh;
      const passed = Math.min(Math.max((vh - rect.top) / total, 0), 1);
      el.style.setProperty("--p", passed.toFixed(4));
      // fade-in: mulai terlihat setelah 10% elemen masuk, penuh di 45%.
      const vis = Math.min(Math.max((passed - 0.1) / 0.35, 0), 1);
      el.style.setProperty("--vis", vis.toFixed(4));
      raf = 0;
    };

    const schedule = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(tick);
    };

    // Preferensi bisa berubah saat halaman hidup: hentikan parallax dan
    // kembalikan posisi netral begitu pengguna memilih gerak minimal.
    const onMotionChange = (event: MediaQueryListEvent) => {
      if (!event.matches) return;
      if (raf) {
        window.cancelAnimationFrame(raf);
        raf = 0;
      }
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      el.style.removeProperty("--p");
      el.style.removeProperty("--vis");
    };

    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    motionQuery.addEventListener("change", onMotionChange);
    tick();

    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      motionQuery.removeEventListener("change", onMotionChange);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  return ref;
}

export function Parallax({
  children,
  depth = 1,
  className,
  style,
  id,
  as = "section",
}: {
  children: ReactNode;
  depth?: number;
  className?: string;
  style?: CSSProperties;
  id?: string;
  as?: "section" | "div";
}) {
  const ref = useParallax<HTMLDivElement>();
  return createElement(
    as,
    {
      ref,
      id,
      className,
      style: { ...style, ["--depth" as string]: depth },
    },
    children
  );
}
