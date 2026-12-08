import { createAdminClient } from "@/lib/supabase/admin";
import { requireAuth } from "@/lib/auth/guards";
import { galleryPathBelongsToBooking, parseStorageObjectPath } from "./ownership";

/**
 * Generate a signed URL for a gallery object.
 * @param objectPath - The object path stored in gallery_items.image_url (e.g., "galleries/<bookingId>/<filename>")
 * @param expiresIn - Expiration time in seconds (default: 3600 = 1 hour)
 * @returns Signed URL or null if failed
 */
export async function createGallerySignedUrl(
  objectPath: string,
  expiresIn: number = 3600,
): Promise<string | null> {
  const admin = createAdminClient();

  const { data, error } = await admin.storage
    .from("galleries")
    .createSignedUrl(objectPath, expiresIn);

  if (error) {
    console.error("Failed to create signed URL:", error);
    return null;
  }

  return data.signedUrl;
}

/**
 * Check if gallery item is expired.
 * @param objectPath - The object path stored in gallery_items.image_url
 * @returns true if expired, false if not expired or check failed
 */
export async function isGalleryItemExpired(objectPath: string): Promise<boolean> {
  const admin = createAdminClient();

  const { data, error } = await admin
    .from("gallery_items")
    .select("expires_at")
    .eq("image_url", objectPath)
    .maybeSingle();

  if (error || !data) {
    // Jika gagal cek atau tidak ditemukan, anggap expired (aman)
    return true;
  }

  if (!data.expires_at) {
    // Tidak ada expiry, tidak expired
    return false;
  }

  return new Date(data.expires_at) < new Date();
}

/**
 * Generate signed URLs for all gallery items of a booking.
 * Ownership is verified using the authenticated session (requireAuth).
 * Both cosplayer and kameko who are participants of the booking can access.
 * @param bookingId - The booking ID
 * @param expiresIn - Expiration time in seconds (default: 3600 = 1 hour)
 * @returns Array of gallery items with signed URLs, or null if failed
 */
export async function getGalleryWithSignedUrls(
  bookingId: string,
  expiresIn: number = 3600,
): Promise<
  Array<{
    id: string;
    booking_id: string;
    image_url: string;
    is_edited: boolean;
    created_at: string;
    signed_url: string | null;
    expired: boolean;
  }> | null
> {
  const viewer = await requireAuth();
  // Allow both cosplayer and kameko who are participants of the booking
  if (viewer.role !== "cosplayer" && viewer.role !== "kameko") {
    return null;
  }

  const admin = createAdminClient();

  // Verify ownership: viewer must be participant of the booking
  const { data: booking, error: bookingError } = await admin
    .from("bookings")
    .select("id, cosplayer_id, kameko_id")
    .eq("id", bookingId)
    .maybeSingle();

  if (bookingError || !booking) {
    return null;
  }

  if (booking.cosplayer_id !== viewer.id && booking.kameko_id !== viewer.id) {
    return null;
  }

  // Get gallery items
  const { data: items, error: itemsError } = await admin
    .from("gallery_items")
    .select("id, booking_id, image_url, is_edited, created_at, expires_at")
    .eq("booking_id", bookingId)
    .order("created_at", { ascending: true });

  if (itemsError) {
    console.error("Failed to fetch gallery items:", itemsError);
    return null;
  }

  // Generate signed URLs for each item.
  // image_url yang bukan object path valid tidak di-signing sama sekali (signed_url = null).
  // Item yang expired: signed_url = null, expired = true
  const itemsWithSignedUrls = await Promise.all(
    (items ?? []).map(async (item) => {
      const objectPath = getObjectPathFromImageUrl(item.image_url);
      const isExpired = item.expires_at ? new Date(item.expires_at) < new Date() : false;

      let signedUrl: string | null = null;
      if (objectPath && !isExpired) {
        // Only sign if the path belongs to this booking (ownership guard).
        // Otherwise leave signed_url null so the item is effectively hidden.
        if (galleryPathBelongsToBooking(item.image_url, bookingId)) {
          signedUrl = await createGallerySignedUrl(objectPath, expiresIn);
        }
      }

      return {
        ...item,
        signed_url: signedUrl,
        expired: isExpired,
      };
    }),
  );

  return itemsWithSignedUrls;
}

/**
 * Validate a gallery item's image_url as an object path inside bucket `galleries`.
 *
 * Setelah migrasi 0011, image_url SELALU berupa object path
 * (`galleries/<bookingId>/<file>`) — bukan URL publik. Bucket privat, jadi
 * tidak ada URL publik yang sah untuk di-fallback.
 *
 * @returns object path BERAWALAN `galleries/` bila valid (kontrak lama:
 *          nilai ini dipakai langsung sebagai key object di bucket), atau
 *          null bila nilainya bukan object path dalam bentuk yang diharapkan.
 */
export function getObjectPathFromImageUrl(imageUrl: string): string | null {
  const path = parseStorageObjectPath(imageUrl, "galleries");
  if (!path) return null;
  // Kembalikan dengan prefix bucket: key object di bucket `galleries`
  // memang menyimpan prefix `galleries/` (upload memakai path lengkap).
  return `galleries/${path}`;
}