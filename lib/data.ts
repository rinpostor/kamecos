import "server-only";

import { isPromotionActive } from "@/lib/promotion-shared";
import { ownedAvatarUrl } from "@/lib/storage/avatar";
import { portfolioPathBelongsToOwner } from "@/lib/storage/ownership";
import { createClient } from "@/lib/supabase/server";
import type {
  Cosplayer as SeedCosplayer,
  GalleryItem,
  Kameko as SeedKameko,
  Package as SeedPackage,
  SeedReview,
} from "@/lib/seed";

export type Kameko = SeedKameko & {
  avatarUrl?: string | null;
  portfolio?: GalleryItem[];
  packages?: SeedPackage[];
  reviews?: SeedReview[];
};

export type KamekoDetail = Kameko & {
  portfolio: GalleryItem[];
  packages: SeedPackage[];
  reviews: SeedReview[];
};

export type Cosplayer = SeedCosplayer & {
  avatarUrl?: string | null;
  gallery?: GalleryItem[];
};

export type DbProfileRow = {
  id: string;
  full_name: string | null;
  handle: string | null;
  city: string | null;
  bio: string | null;
  avatar_url: string | null;
  rating?: number | null;
  rating_count?: number | null;
  styles?: string[] | null;
  is_verified?: boolean | null;
  promoted_until?: string | null;
  cosplayer_promoted_until?: string | null;
};

const PUBLIC_PROFILE_SELECT =
  "id, full_name, handle, city, bio, avatar_url, rating:rating_avg, rating_count, styles, is_verified, promoted_until, cosplayer_promoted_until";

/** Portofolio kameko dari DB (portfolio_items, public-read). */
async function loadDbPortfolioForKameko(dbKamekoId: string): Promise<GalleryItem[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("portfolio_items")
      .select("id, kameko_id, title, image_url, genre, created_at")
      .eq("kameko_id", dbKamekoId)
      .order("created_at", { ascending: false });

    if (error || !data) return [];

    // Sembunyikan foto warisan: hanya foto yang folder penyimpanannya milik
    // kameko ini yang boleh tampil.
    return data
      .filter((row) => portfolioPathBelongsToOwner(String(row.image_url), String(row.kameko_id)))
      .map((row) => ({
      id: String(row.id),
      title: String(row.title),
      cosplayer: "",
      cosplayerName: "",
      cosplayerId: "",
      kamekoId: String(row.kameko_id),
      genre: String(row.genre ?? ""),
      gradient: "",
      imageUrl: String(row.image_url),
      createdAt: row.created_at ? String(row.created_at) : null,
    }));
  } catch {
    return [];
  }
}

/** Paket MILIK PLATFORM (REQ-031): satu katalog packages berlaku untuk semua kameko. */
async function loadDbPackagesForKameko(dbKamekoId: string): Promise<SeedPackage[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("packages")
      .select("id, slug, name, price, description, features")
      .eq("is_active", true)
      .not("price", "is", null)
      .order("sort_order", { ascending: true });

    if (error || !data || data.length === 0) return [];

    return data.map((pkg) => ({
      id: String(pkg.id),
      slug: String(pkg.slug),
      kamekoId: dbKamekoId,
      name: String(pkg.name),
      price: Number(pkg.price ?? 0),
      desc: String(pkg.description ?? ""),
      features: Array.isArray(pkg.features) ? (pkg.features as string[]) : [],
    }));
  } catch {
    return [];
  }
}

/** Ulasan publik per kameko dari tabel reviews (policy ulasan_public_read). */
async function loadDbReviewsForKameko(dbKamekoId: string): Promise<SeedReview[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("reviews")
      .select("id, rating, comment, created_at, reviewer_id")
      .eq("kameko_id", dbKamekoId)
      .order("created_at", { ascending: false });

    if (error || !data) return [];

    // Ambil nama reviewer dari profiles lewat FK reviewer_id.
    const reviewerIds = Array.from(
      new Set(data.map((r) => r.reviewer_id).filter(Boolean) as string[])
    );
    const reviewerNames = new Map<string, string>();
    if (reviewerIds.length > 0) {
      const { data: prof } = await supabase
        .from("profiles")
        .select("id, full_name")
        .in("id", reviewerIds);
      for (const row of prof ?? []) {
        reviewerNames.set(String(row.id), String(row.full_name ?? "Cosplayer"));
      }
    }

    return data.map((row: Record<string, unknown>) => ({
      id: String(row.id ?? ""),
      kamekoId: String(row.kameko_id ?? ""),
      cosplayerName: reviewerNames.get(String(row.reviewer_id ?? "")) ?? "Cosplayer",
      rating: Number(row.rating ?? 0),
      comment: String(row.comment ?? ""),
      date: row.created_at
        ? new Date(String(row.created_at)).toLocaleDateString("id-ID")
        : "",
    }));
  } catch {
    return [];
  }
}

/** Galeri publik cosplayer dari DB: portofolio pribadi (cosplayer_portfolio_items). */
async function loadDbGalleryForCosplayer(dbCosplayerId: string): Promise<GalleryItem[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("cosplayer_portfolio_items")
      .select("id, title, image_url, character_name, created_at")
      .eq("cosplayer_id", dbCosplayerId)
      .order("created_at", { ascending: false });

    if (error || !data) return [];

    const items: GalleryItem[] = [];
    for (const row of data) {
      if (!portfolioPathBelongsToOwner(String(row.image_url), dbCosplayerId)) continue;
      items.push({
        id: String(row.id),
        title: String(row.title),
        cosplayer: "",
        cosplayerName: "",
        cosplayerId: dbCosplayerId,
        genre: row.character_name ? String(row.character_name) : "Portofolio",
        gradient: "",
        imageUrl: String(row.image_url),
        createdAt: row.created_at ? String(row.created_at) : null,
      });
    }
    items.sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")));
    return items;
  } catch {
    return [];
  }
}

function dbProfileToKameko(db: DbProfileRow): SeedKameko {
  const handle = db.handle ? `@${db.handle}` : "@kameko";
  return {
    id: db.id,
    slug: db.handle || db.id,
    name: db.full_name || "Fotografer",
    handle,
    city: db.city || "-",
    bio: db.bio || "",
    avatarUrl: ownedAvatarUrl(db.avatar_url, db.id),
    avatarGradient: "from-slate-400 to-slate-600",
    styles: Array.isArray(db.styles) ? db.styles : [],
    priceFrom: 0,
    rating: Number(db.rating ?? 0),
    reviewCount: Number(db.rating_count ?? 0),
    verified: Boolean(db.is_verified),
    promoted: isPromotionActive(db.promoted_until ?? null, Date.now()),
  };
}

function dbProfileToCosplayer(db: DbProfileRow): Cosplayer {
  const handle = db.handle ? `@${db.handle}` : "@cosplayer";
  const styles = Array.isArray(db.styles) ? db.styles : [];
  return {
    id: db.id,
    name: db.full_name || "Cosplayer",
    handle,
    city: db.city || "-",
    genre: styles[0] || "Cosplay",
    genres: styles.length ? styles : [],
    bio: db.bio || "",
    avatarGradient: "from-pink-400 to-violet-500",
    avatarUrl: ownedAvatarUrl(db.avatar_url, db.id) || null,
    promoted: isPromotionActive(db.cosplayer_promoted_until ?? null, Date.now()),
    gallery: [],
  };
}

/** Resolusi profil DB untuk ref apapun (handle atau UUID), wajib ada di DB. */
export async function resolveKamekoDbProfile(
  ref: string
): Promise<{ db: DbProfileRow | null }> {
  try {
    const supabase = await createClient();
    const h = ref.replace(/^@/, "").trim();

    if (h) {
      const { data: byHandle } = await supabase
        .from("profiles")
        .select(PUBLIC_PROFILE_SELECT)
        .eq("role", "kameko")
        .eq("handle", h)
        .limit(1)
        .maybeSingle();
      if (byHandle) return { db: byHandle as DbProfileRow };
    }

    // Kalau ref terlihat UUID, coba via id.
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ref);
    if (isUuid) {
      const { data: byId } = await supabase
        .from("profiles")
        .select(PUBLIC_PROFILE_SELECT)
        .eq("role", "kameko")
        .eq("id", ref)
        .limit(1)
        .maybeSingle();
      if (byId) return { db: byId as DbProfileRow };
    }

    return { db: null };
  } catch {
    return { db: null };
  }
}

function buildKamekoDetail(
  db: DbProfileRow | null,
  dbPackages: SeedPackage[],
  dbPortfolio: GalleryItem[],
  dbReviews: SeedReview[]
): KamekoDetail | null {
  if (!db) return null;
  const base = dbProfileToKameko(db);
  const merged: KamekoDetail = {
    ...base,
    id: db.id,
    slug: db.handle || db.id,
    name: db.full_name || base.name,
    handle: db.handle ? `@${db.handle}` : base.handle,
    city: db.city || base.city,
    bio: db.bio || base.bio,
    avatarUrl: ownedAvatarUrl(db.avatar_url, db.id) || base.avatarUrl,
    rating: Number(db.rating ?? base.rating),
    reviewCount: Number(db.rating_count ?? base.reviewCount),
    priceFrom:
      dbPackages.length > 0
        ? Math.min(...dbPackages.map((p) => p.price))
        : base.priceFrom ?? 0,
    portfolio: dbPortfolio,
    packages: dbPackages,
    reviews: dbReviews,
  };
  return merged;
}

/** Detail kameko lengkap (paket, portofolio, ulasan) — semua dari DB. */
export async function getKamekoDetail(ref: string): Promise<KamekoDetail | null> {
  const { db } = await resolveKamekoDbProfile(ref);
  if (!db) return null;

  const [dbPackages, dbPortfolio, dbReviews] = await Promise.all([
    loadDbPackagesForKameko(db.id),
    loadDbPortfolioForKameko(db.id),
    loadDbReviewsForKameko(db.id),
  ]);

  return buildKamekoDetail(db, dbPackages, dbPortfolio, dbReviews);
}

/** Semua kameko dari tabel profiles (role = kameko). Promosi aktif tampil
 *  paling depan, sisanya urut rating. */
export async function getAllKamekos(): Promise<Kameko[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("profiles")
      .select(PUBLIC_PROFILE_SELECT)
      .eq("role", "kameko")
      .order("rating_avg", { ascending: false })
      .order("rating_count", { ascending: false });

    if (!error && data) {
      return data
        .map((row) => {
          const base = dbProfileToKameko(row as DbProfileRow);
          return {
            ...base,
            id: row.id,
            slug: row.handle || row.id,
            name: row.full_name || base.name,
            handle: row.handle ? `@${row.handle}` : base.handle,
            city: row.city || base.city,
            bio: row.bio || base.bio,
            avatarUrl: row.avatar_url || base.avatarUrl,
            rating: Number(row.rating ?? base.rating),
            reviewCount: Number(row.rating_count ?? base.reviewCount),
            priceFrom: 0,
          };
        })
        .sort((a, b) => Number(Boolean(b.promoted)) - Number(Boolean(a.promoted)));
    }
  } catch {
    // DB-only: kalau gagal, hasilnya kosong.
  }
  return [];
}

/** Semua cosplayer dari tabel profiles (role = cosplayer). Promosi aktif
 *  tampil paling depan, sisanya urut nama. */
export async function getAllCosplayers(): Promise<Cosplayer[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("profiles")
      .select(PUBLIC_PROFILE_SELECT)
      .eq("role", "cosplayer")
      .order("full_name", { ascending: true });

    if (!error && data) {
      return data
        .map((row) => dbProfileToCosplayer(row as DbProfileRow))
        .sort((a, b) => Number(Boolean(b.promoted)) - Number(Boolean(a.promoted)));
    }
  } catch {
    // DB-only: kalau gagal, hasilnya kosong.
  }
  return [];
}

/** Alias kompatibilitas: semua cosplayer dari DB. */
export async function fetchAllCosplayers(): Promise<Cosplayer[]> {
  return getAllCosplayers();
}

/** Cosplayer unggulan untuk beranda (dari DB, diurutkan rating). */
export async function getFeaturedCosplayers(limit = 4): Promise<Cosplayer[]> {
  const all = await getAllCosplayers();
  return all.slice(0, limit);
}

/** Semua kameko untuk halaman Jelajahi Fotografer (dari DB). */
export async function fetchKamekos(): Promise<Kameko[]> {
  return getAllKamekos();
}

/** Kameko unggulan untuk beranda (dari DB). */
export async function getFeaturedKamekos(limit = 4): Promise<Kameko[]> {
  const all = await fetchKamekos();
  return all.slice(0, limit);
}

export async function fetchKamekoById(ref: string): Promise<KamekoDetail | null> {
  return getKamekoDetail(ref);
}

/** Profil publik cosplayer: resolusi DB (handle atau UUID). */
export async function fetchCosplayerById(id: string): Promise<Cosplayer | null> {
  const ref = decodeURIComponent(id).trim();
  try {
    const supabase = await createClient();
    const h = ref.replace(/^@/, "");
    const select = PUBLIC_PROFILE_SELECT;
    let db: DbProfileRow | null = null;

    if (h) {
      const { data } = await supabase
        .from("profiles")
        .select(select)
        .eq("role", "cosplayer")
        .eq("handle", h)
        .limit(1)
        .maybeSingle();
      db = data ?? null;
    }
    if (!db) {
      const isUuid =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ref);
      if (isUuid) {
        const { data } = await supabase
          .from("profiles")
          .select(select)
          .eq("role", "cosplayer")
          .eq("id", ref)
          .limit(1)
          .maybeSingle();
        db = data ?? null;
      }
    }

    if (db) {
      const gallery = await loadDbGalleryForCosplayer(db.id);
      return {
        ...dbProfileToCosplayer(db),
        gallery,
      };
    }
  } catch {
    // DB-only: kalau gagal, hasilnya null.
  }
  return null;
}

/** Galeri unggulan beranda: item portofolio cosplayer terbaru dengan nama pemilik.
 *  `limit` opsional — tanpa limit, semua item diambil (dipakai beranda). */
export async function fetchFeaturedGallery(limit?: number): Promise<GalleryItem[]> {
  try {
    const supabase = await createClient();
    const columns =
      "id, title, image_url, character_name, created_at, cosplayer_id, cosplayer:profiles!cosplayer_portfolio_items_cosplayer_id_fkey(full_name)";

    const query = (pinnedFirst: boolean) => {
      const ordered = pinnedFirst
        ? // Foto yang disematkan tampil lebih dulu, sisa slot diisi foto terbaru.
          supabase
            .from("cosplayer_portfolio_items")
            .select(columns)
            .order("is_pinned", { ascending: false })
            .order("pinned_at", { ascending: false, nullsFirst: false })
            .order("created_at", { ascending: false })
        : supabase
            .from("cosplayer_portfolio_items")
            .select(columns)
            .order("created_at", { ascending: false });
      return limit === undefined ? ordered : ordered.limit(limit);
    };

    let { data, error } = await query(true);

    if (error) {
      // Migrasi sematan belum diterapkan: pakai urutan lama.
      ({ data, error } = await query(false));
    }

    if (error || !data) return [];

    return data
      .filter((row) => portfolioPathBelongsToOwner(String(row.image_url), String(row.cosplayer_id)))
      .map((row) => ({
      id: String(row.id),
      title: String(row.title),
      cosplayer: "",
      cosplayerName:
        (row.cosplayer as { full_name?: string } | null)?.full_name ?? "Cosplayer",
      cosplayerId: String(row.cosplayer_id),
      genre: row.character_name ? String(row.character_name) : "Portofolio",
      gradient: "",
      imageUrl: String(row.image_url),
      createdAt: row.created_at ? String(row.created_at) : null,
    }));
  } catch {
    return [];
  }
}

/** ID UUID kameko untuk ref apa pun (digunakan form booking). */
export async function getKamekoDbId(ref: string): Promise<string | null> {
  const { db } = await resolveKamekoDbProfile(ref);
  return db?.id ?? null;
}

/** Opsi filter kota/gaya/genre dari DB. */
export async function fetchFilterOptions(): Promise<{
  cities: string[];
  styles: string[];
  genres: string[];
}> {
  const cities = new Set<string>();
  const styles = new Set<string>();
  const genres = new Set<string>();

  try {
    const supabase = await createClient();
    const [kamekoRes, cosplayerRes] = await Promise.all([
      supabase
        .from("profiles")
        .select("city, styles")
        .eq("role", "kameko")
        .not("city", "is", null),
      supabase
        .from("profiles")
        .select("city, styles")
        .eq("role", "cosplayer")
        .not("city", "is", null),
    ]);
    for (const row of kamekoRes.data ?? []) {
      if (row.city) cities.add(String(row.city));
      if (row.styles) for (const s of row.styles) styles.add(String(s));
    }
    for (const row of cosplayerRes.data ?? []) {
      if (row.city) cities.add(String(row.city));
      if (row.styles) for (const g of row.styles) genres.add(String(g));
    }
  } catch {
    // DB-only: kalau gagal, hasilnya kosong.
  }

  return {
    cities: Array.from(cities).sort((a, b) => a.localeCompare(b, "id")),
    styles: Array.from(styles).sort((a, b) => a.localeCompare(b, "id")),
    genres: Array.from(genres).sort((a, b) => a.localeCompare(b, "id")),
  };
}
