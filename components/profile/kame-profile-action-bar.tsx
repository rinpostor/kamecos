"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { CalendarCheck2, Heart, Share2 } from "lucide-react";

import { Button } from "@/components/ui/button";

type Props = {
  subjectId: string;
  subjectName: string;
  subjectType: "kameko" | "cosplayer";
  bookingHref?: string;
};

function storageKey(subjectType: "kameko" | "cosplayer") {
  return `kamecos:favorites:${subjectType}`;
}

function readFavorites(key: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function writeFavorites(key: string, ids: string[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    // ignore: storage bisa diblokir (private mode / kebijakan browser)
  }
}

/** Event lokal untuk memberitahu komponen lain di tab yang sama saat favorit berubah. */
const FAVORITES_EVENT = "kamecos:favorites-changed";

function subscribeFavorites(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(FAVORITES_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(FAVORITES_EVENT, onChange);
  };
}

export function KameProfileActionBar({ subjectId, subjectName, subjectType, bookingHref }: Props) {
  const key = useMemo(() => storageKey(subjectType), [subjectType]);
  const [shareMsg, setShareMsg] = useState<string | null>(null);

  // Favorit berada di localStorage (store eksternal), jadi dibaca lewat
  // useSyncExternalStore: SSR memakai getServerSnapshot (false) lalu client
  // mengambil nilai sebenarnya tanpa setState di dalam effect.
  const savedInStore = useSyncExternalStore(
    subscribeFavorites,
    () => readFavorites(key).includes(subjectId),
    () => false
  );
  // Fallback saat localStorage diblokir: simpan status sesaat di state.
  const [fallbackSaved, setFallbackSaved] = useState<boolean | null>(null);
  const saved = fallbackSaved ?? savedInStore;

  const profileUrl = useMemo(() => {
    if (typeof window === "undefined") return "";
    return window.location.href;
  }, []);

  function toggleFavorite() {
    try {
      const current = readFavorites(key);
      const next = current.includes(subjectId)
        ? current.filter((id) => id !== subjectId)
        : [...current, subjectId];
      writeFavorites(key, next);
      setFallbackSaved(null);
      window.dispatchEvent(new Event(FAVORITES_EVENT));
    } catch {
      setFallbackSaved(!(fallbackSaved ?? savedInStore));
    }
  }

  async function handleShare() {
    const roleLabel = subjectType === "kameko" ? "fotografer" : "cosplayer";
    const title = `Profil ${subjectName} | Kamecos`;
    const text = `Lihat profil ${roleLabel} ${subjectName} di Kamecos`;
    const url = profileUrl || (typeof window !== "undefined" ? window.location.href : "");

    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({ title, text, url });
        setShareMsg("Tautan dibagikan.");
        return;
      }
    } catch {
      // user batal / share gagal -> lanjut fallback clipboard
    }

    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText && url) {
        await navigator.clipboard.writeText(url);
        setShareMsg("Tautan profil disalin.");
        return;
      }
    } catch {
      // ignore
    }

    setShareMsg(url ? "Salin tautan dari bilah alamat browser." : "Fitur bagikan tidak tersedia di perangkat ini.");
  }

  useEffect(() => {
    if (!shareMsg) return;
    const t = window.setTimeout(() => setShareMsg(null), 2500);
    return () => window.clearTimeout(t);
  }, [shareMsg]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {bookingHref ? (
          <Button asChild className="flex-1 sm:flex-none">
            <Link href={bookingHref}>
              <CalendarCheck2 className="mr-2 size-4" /> Booking sekarang
            </Link>
          </Button>
        ) : null}
        <Button
          type="button"
          variant={saved ? "secondary" : "outline"}
          onClick={toggleFavorite}
          className="flex-1 sm:flex-none"
        >
          <Heart className={`mr-2 size-4 ${saved ? "fill-current" : ""}`} />
          {saved ? "Tersimpan" : "Simpan favorit"}
        </Button>
        <Button type="button" variant="outline" onClick={handleShare} className="flex-1 sm:flex-none">
          <Share2 className="mr-2 size-4" /> Bagikan
        </Button>
      </div>
      {shareMsg ? <p className="text-xs text-muted-foreground">{shareMsg}</p> : null}
    </div>
  );
}
