/**
 * Ownership validation for Supabase Storage paths.
 *
 * Rules:
 * - Gallery items: image_url must be `galleries/<bookingId>/<filename>` where
 *   bookingId matches the booking the viewer participates in.
 * - Portfolio items: image_url must be `portfolios/<ownerId>/<filename>` where
 *   ownerId matches the authenticated user (or admin).
 * - Reject paths with traversal (`..`)) or external hosts.
 * - All functions are pure — no runtime Supabase calls.
 */

/** Hostname of the Supabase storage API (without trailing slash). */
export const SUPABASE_STORAGE_HOST = (() => {
  const url = typeof process !== "undefined" ? process.env?.NEXT_PUBLIC_SUPABASE_URL : undefined;
  return (url ?? "").replace(/\/$/, "").replace(/^https?:\/\//, "");
})();

/**
 * Parse an image URL / object path and return the path INSIDE the bucket
 * (without the `galleries/` / `portfolios/` prefix), or null if the value is
 * external, contains traversal, or is malformed.
 *
 * If the URL starts with http:// or https://, only the path portion after
 * /storage/v1/object/public/<bucket>/ is kept and validated.
 * If the URL already looks like a bare object path (e.g. "galleries/..."),
 * it is validated directly.
 *
 * @param imageUrl The image_url value from the DB (may be full URL or bare path)
 * @param bucket   Expected bucket name (e.g. "galleries" or "portfolios")
 * @returns Path inside the bucket (prefix stripped), or null if invalid
 */
export function parseStorageObjectPath(
  imageUrl: string,
  bucket: "galleries" | "portfolios" = "galleries",
): string | null {
  const raw = imageUrl.trim();

  // --- Bare path (already without host) ---
  if (!raw.startsWith("/") && !raw.startsWith("http://") && !raw.startsWith("https://")) {
    // Must be galleries/<bookingId>/<filename> or portfolios/<ownerId>/<filename>
    const prefix = bucket + "/";
    if (raw.startsWith(prefix)) {
      const after = raw.slice(prefix.length);
      // Reject if contains path traversal
      if (after.includes("..")) return null;
      // Must have at least one segment for id and a filename after
      const parts = after.split("/");
      if (parts.length < 2) return null; // need id + filename
      return after;
    }
    return null;
  }

  // --- Full URL (http/https) ---
  // Strip to the Supabase storage path. URL cacat (bukan URL sah) ditolak,
  // bukan melempar TypeError yang memecahkan 500 di route pemanggil.
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }

  const host = parsed.hostname.replace(/\.$/, "");
  // Tolak host yang bukan host Supabase proyek ini.
  if (SUPABASE_STORAGE_HOST && host !== SUPABASE_STORAGE_HOST) return null;

  // Extract path after /storage/v1/object/public/<bucket>/
  const pathPrefix = `/storage/v1/object/public/${bucket}/`;
  let path = parsed.pathname;
  if (!path.startsWith(pathPrefix)) return null;
  path = decodeURIComponent(path.slice(pathPrefix.length));

  // Reject traversal
  if (path.includes("..")) return null;

  // Must have at least id segment and filename
  const parts = path.split("/");
  if (parts.length < 2) return null;

  return path;
}

/**
 * Verify that a gallery item's image_url path belongs to a booking the
 * authenticated viewer participates in.
 *
 * This is a client-side guard; the primary defense is the DB trigger.
 *
 * @param imageUrl  The image_url from gallery_items
 * @param bookingId The booking ID the viewer claims participation in
 * @returns true if the path's booking segment matches, false otherwise
 */
export function galleryPathBelongsToBooking(imageUrl: string, bookingId: string): boolean {
  const path = parseStorageObjectPath(imageUrl, "galleries");
  if (!path) return false;
  // path format: "<bookingId>/<filename>"
  const segments = path.split("/");
  if (segments.length < 2) return false;
  const itemBookingId = segments[0];
  return itemBookingId === bookingId;
}

/**
 * Verify that a portfolio / cosplayer-portfolio item's image_url path belongs
 * to the authenticated owner.
 *
 * @param imageUrl  The image_url from portfolio_items / cosplayer_portfolio_items
 * @param ownerId   The user ID that should own the folder
 * @returns true if the path's owner segment matches, false otherwise
 */
export function portfolioPathBelongsToOwner(imageUrl: string, ownerId: string): boolean {
  const path = parseStorageObjectPath(imageUrl, "portfolios");
  if (!path) return false;
  // path format: "<ownerId>/<filename>"
  const segments = path.split("/");
  if (segments.length < 2) return false;
  const itemOwnerId = segments[0];
  return itemOwnerId === ownerId;
}
