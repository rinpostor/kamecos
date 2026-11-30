/*
  ============================================================
  SEED (LEGACY) — tidak lagi memuat data dummy.
  ============================================================
  Sejak produksi, SELURUH data diambil langsung dari database
  Supabase (lihat lib/data.ts). Modul ini hanya mempertahankan:
    - tipe data bersama (Kameko, Cosplayer, GalleryItem, Package, …)
    - forward compat: formatRupiah / initials kini dari lib/format.

  Array data (galleryItems, cosplayers, kamekos, packages,
  seedReviews) DIBUANG. Jangan menambahkan data dummy di sini.
  ============================================================
*/

export { formatRupiah, initials } from "@/lib/format";

export type Kameko = {
  id: string;
  /** slug URL opsional; untuk data DB ini = handle tanpa @ */
  slug?: string;
  name: string;
  handle?: string;
  city: string;
  styles: string[];
  rating: number;
  reviewCount: number;
  priceFrom: number;
  verified?: boolean;
  ad?: boolean;
  bio?: string;
  avatarGradient?: string;
  /** URL avatar dari DB (profiles.avatar_url) */
  avatarUrl?: string | null;
  /** Apakah kameko ini sedang dipromosikan (badge "Dipromosikan") */
  promoted?: boolean;
};

export type Cosplayer = {
  id: string;
  name: string;
  handle: string;
  city: string;
  genre: string;
  genres?: string[];
  bio: string;
  avatarGradient: string;
  /** URL avatar dari DB (profiles.avatar_url) */
  avatarUrl?: string | null;
  /** Status promosi dihitung dari masa berlaku saat data dimuat di server. */
  promoted?: boolean;
};

export type GalleryItem = {
  id: string;
  title: string;
  cosplayer: string;
  cosplayerName: string;
  cosplayerId: string;
  kamekoId?: string;
  genre: string;
  gradient: string;
  description?: string;
  /** URL gambar asli dari DB (portfolio_items / cosplayer_portfolio_items) */
  imageUrl?: string | null;
  /** waktu dibuat (ISO) untuk urutan galeri DB */
  createdAt?: string | null;
};

export type Package = {
  id: string;
  slug: string;
  name: string;
  price: number;
  desc: string;
  features: string[];
  highlight?: boolean;
  kamekoId?: string;
};

export type SeedReview = {
  id: string;
  kamekoId: string;
  cosplayerName: string;
  rating: number;
  comment: string;
  date: string;
};

/** Alias kompatibilitas dengan seed lama. */
export type Review = SeedReview;

/** Harga platform untuk seluruh fotografer (single price). */
export const PLATFORM_PACKAGE_PRICE = 350_000;

// ---------------------------------------------------------------------------
// Data array seed — KOSONG (produksi: semua dari DB)
// ---------------------------------------------------------------------------

export const galleryItems: GalleryItem[] = [];
export const cosplayers: Cosplayer[] = [];
export const kamekos: Kameko[] = [];
export const packages: Package[] = [];

/** Alias kompatibilitas (dipakai komponen beranda). */
export const paketList = packages;

/** Kompatibilitas: data unggulan untuk beranda. */
export const featuredCosplayers: Cosplayer[] = cosplayers.slice(0, 4);
export const featuredKamekos: Kameko[] = kamekos.slice(0, 4);

export const seedReviews: SeedReview[] = [];

// ---------------------------------------------------------------------------
// HELPER — tidak lagi berguna (data kosong); dipertahankan agar impor lama
// tidak patah sampai seluruh konsumen dimigrasi.
// ---------------------------------------------------------------------------

export function getCosplayerById(id: string): Cosplayer | undefined {
  return cosplayers.find((c) => c.id === id);
}

export function getCosplayerByRef(ref: string): Cosplayer | undefined {
  if (!ref) return undefined;
  const r = ref.trim();
  const h = r.replace(/^@/, "").toLowerCase();
  return (
    cosplayers.find((c) => c.id === r) ||
    cosplayers.find((c) => c.handle.replace(/^@/, "").toLowerCase() === h) ||
    cosplayers.find((c) => c.name.toLowerCase() === r.toLowerCase())
  );
}

export function getKamekoById(id: string): Kameko | undefined {
  return kamekos.find((k) => k.id === id);
}

export function getKamekoBySlug(slug: string): Kameko | undefined {
  const key = decodeURIComponent(slug).trim().toLowerCase();
  const byHandle = key.startsWith("@") ? key : "@" + key;
  return kamekos.find((k) => {
    if (k.id.toLowerCase() === key) return true;
    if (k.handle?.toLowerCase() === key || k.handle?.toLowerCase() === byHandle)
      return true;
    return k.name.toLowerCase().replace(/\s+/g, "-") === key;
  });
}

export function getKamekoByRef(ref: string): Kameko | undefined {
  if (!ref) return undefined;
  const r = ref.trim();
  const h = r.replace(/^@/, "").toLowerCase();
  return (
    kamekos.find((k) => k.id === r) ||
    kamekos.find((k) => k.slug === r) ||
    kamekos.find((k) => k.slug?.toLowerCase() === r.toLowerCase()) ||
    kamekos.find((k) => k.handle?.replace(/^@/, "").toLowerCase() === h)
  );
}

export function getPackageBySlug(kamekoId: string, slug: string): Package | undefined {
  const key = slug.trim().toLowerCase();
  return packages.find((p) => p.kamekoId === kamekoId && p.slug.toLowerCase() === key);
}

export function getKamekoPackages(kamekoId: string): Package[] {
  return packages.filter((p) => p.kamekoId === kamekoId);
}

export function getReviewsForKameko(kamekoId: string): SeedReview[] {
  return seedReviews.filter((r) => r.kamekoId === kamekoId);
}

export function getGalleryItemsForKameko(id: string): GalleryItem[] {
  return galleryItems.filter((g) => g.kamekoId === id);
}

export function getGalleryItemsForCosplayer(id: string): GalleryItem[] {
  return galleryItems.filter((g) => g.cosplayerId === id);
}

export function getAllCities(): string[] {
  return Array.from(
    new Set([...kamekos.map((k) => k.city), ...cosplayers.map((c) => c.city)])
  ).sort();
}

export function getAllStyles(): string[] {
  return getAllKamekoStyles();
}

export function getAllKamekoStyles(): string[] {
  return Array.from(new Set(kamekos.flatMap((k) => k.styles))).sort();
}

export function getAllCosplayerCities(): string[] {
  return Array.from(new Set(cosplayers.map((c) => c.city))).sort();
}

export function getAllCosplayerGenres(): string[] {
  return Array.from(
    new Set(cosplayers.flatMap((c) => c.genres?.length ? c.genres : [c.genre]))
  ).sort();
}
