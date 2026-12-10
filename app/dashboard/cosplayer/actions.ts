"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAuth } from "@/lib/auth/guards";
import type { DashboardActionState, CosplayerDashboardGalleryItem } from "@/lib/cosplayer-dashboard";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { notifyReviewReceived } from "@/lib/notifications";
import { getGalleryWithSignedUrls } from "@/lib/storage/gallery";
import { activatePromotionPurchase } from "@/lib/payment/promotion-activation";
import { imageExtension, sniffImageMime } from "@/lib/uploads/image-sniff";
import { MAX_AVATAR_BYTES } from "@/lib/uploads/limits";



const DASHBOARD_PATH = "/dashboard/cosplayer";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function failure(message: string): DashboardActionState {
  return { status: "error", message };
}

function success(message: string): DashboardActionState {
  return { status: "success", message };
}

function readId(formData: FormData, key: string) {
  const value = String(formData.get(key) ?? "");
  return UUID_PATTERN.test(value) ? value : null;
}

function readRating(formData: FormData) {
  const rating = Number(formData.get("rating"));
  return Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : null;
}

function readComment(formData: FormData) {
  const comment = String(formData.get("comment") ?? "").trim();
  return comment.length <= 2000 ? comment : null;
}

function readString(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function refreshDashboard(bookingId?: string) {
  revalidatePath(DASHBOARD_PATH);
  if (bookingId) {
    revalidatePath(`/booking/${bookingId}`);
    revalidatePath(`/booking/${bookingId}/bayar`);
  }
}

function publicAvatarUrl(path: string) {
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  if (!baseUrl) return null;
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  return `${baseUrl}/storage/v1/object/public/avatars/${encodedPath}`;
}

function publicPortfolioUrl(path: string) {
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  if (!baseUrl) return null;
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  return `${baseUrl}/storage/v1/object/public/portfolios/${encodedPath}`;
}

function ownedAvatarPath(url: string | null, userId: string) {
  if (!url) return null;
  try {
    const pathname = new URL(url).pathname;
    const marker = "/storage/v1/object/public/avatars/";
    const index = pathname.indexOf(marker);
    if (index < 0) return null;
    const path = decodeURIComponent(pathname.slice(index + marker.length));
    return path.startsWith(`${userId}/`) && !path.slice(userId.length + 1).includes("/")
      ? path
      : null;
  } catch {
    return null;
  }
}

/**
 * Ambil object path portofolio HANYA bila objeknya berada di folder milik user.
 *
 * Sebelumnya path diambil apa adanya dari image_url di DB lalu dihapus dengan
 * service_role, sehingga image_url yang menunjuk folder pengguna lain bisa
 * dipakai untuk menghapus berkas orang lain (IDOR). Fungsi ini menolak path di
 * luar `<userId>/` dan path dengan traversal.
 */
function ownedPortfolioPath(url: string, userId: string): string | null {
  if (!url) return null;
  try {
    const pathname = new URL(url).pathname;
    const marker = "/storage/v1/object/public/portfolios/";
    const index = pathname.indexOf(marker);
    if (index < 0) return null;
    const path = decodeURIComponent(pathname.slice(index + marker.length));
    if (!path || path.includes("..") || path.includes("\\")) return null;
    return path.startsWith(`${userId}/`) ? path : null;
  } catch {
    return null;
  }
}

export async function updateCosplayerProfile(
  _previous: DashboardActionState,
  formData: FormData,
): Promise<DashboardActionState> {
  const viewer = await requireAuth();
  if (viewer.role !== "cosplayer") return failure("Aksi ini hanya tersedia untuk cosplayer.");

  const fullName = String(formData.get("fullName") ?? "").trim();
  const city = String(formData.get("city") ?? "").trim();
  const bio = String(formData.get("bio") ?? "").trim();
  let avatarPath = String(formData.get("avatarPath") ?? "").trim();

  if (fullName.length < 2 || fullName.length > 80) {
    return failure("Nama harus terdiri dari 2 sampai 80 karakter.");
  }
  if (city.length > 100) return failure("Nama kota maksimal 100 karakter.");
  if (bio.length > 1000) return failure("Bio maksimal 1.000 karakter.");

  // Avatar: baca isi file, bukan nama atau MIME dari klien. Nama file .jpg
  // tidak menjamin isinya gambar.
  const avatarFile = formData.get("avatar");
  if (avatarFile instanceof File && avatarFile.size > 0) {
    if (avatarFile.size > MAX_AVATAR_BYTES) {
      return failure(
        `Ukuran avatar maksimum ${Math.round(MAX_AVATAR_BYTES / (1024 * 1024))} MB.`,
      );
    }

    const bytes = new Uint8Array(await avatarFile.arrayBuffer());
    const mime = sniffImageMime(bytes);
    if (!mime) {
      return failure("Avatar harus berupa gambar JPG, PNG, atau WebP yang valid.");
    }

    const uploadPath = `${viewer.id}/avatar-${Date.now()}.${imageExtension(mime)}`;
    const uploader = await createClient();
    const { error: uploadError } = await uploader.storage
      .from("avatars")
      .upload(uploadPath, bytes, { contentType: mime, upsert: true });

    if (uploadError) {
      console.error("Unggah avatar gagal:", uploadError);
      return failure("Avatar gagal diunggah. Coba lagi.");
    }
    avatarPath = uploadPath;
  }

  const ownedPathPattern = new RegExp(`^${viewer.id}/[a-zA-Z0-9][a-zA-Z0-9._-]*$`);
  if (avatarPath && (!ownedPathPattern.test(avatarPath) || avatarPath.includes(".."))) {
    return failure("Lokasi avatar tidak valid. Pilih dan unggah gambar kembali.");
  }

  const avatarUrl = avatarPath ? publicAvatarUrl(avatarPath) : null;
  if (avatarPath && !avatarUrl) return failure("Konfigurasi penyimpanan avatar belum tersedia.");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .update({
      full_name: fullName,
      city: city || null,
      bio: bio || null,
      updated_at: new Date().toISOString(),
      ...(avatarUrl ? { avatar_url: avatarUrl } : {}),
    })
    .eq("id", viewer.id)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Gagal memperbarui profil cosplayer:", error);
    return failure("Profil belum dapat disimpan. Coba lagi.");
  }
  if (!data) return failure("Profil tidak ditemukan.");

  if (avatarPath) {
    const previousPath = ownedAvatarPath(viewer.avatar_url, viewer.id);
    if (previousPath && previousPath !== avatarPath) {
      const { error: removeError } = await supabase.storage.from("avatars").remove([previousPath]);
      if (removeError) console.error("Avatar lama belum dapat dihapus:", removeError);
    }
  }

  revalidatePath(DASHBOARD_PATH);
  revalidatePath("/profil");
  return success("Profil berhasil diperbarui.");
}

export async function cancelCosplayerBooking(
  _previous: DashboardActionState,
  formData: FormData,
): Promise<DashboardActionState> {
  const viewer = await requireAuth();
  if (viewer.role !== "cosplayer") return failure("Aksi ini hanya tersedia untuk cosplayer.");
  const bookingId = readId(formData, "bookingId");
  if (!bookingId) return failure("ID booking tidak valid.");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .update({ status: "dibatalkan" })
    .eq("id", bookingId)
    .eq("cosplayer_id", viewer.id)
    .eq("status", "menunggu_konfirmasi")
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Gagal membatalkan booking:", error);
    return failure("Booking belum dapat dibatalkan. Coba lagi.");
  }
  if (!data) {
    return failure("Booking hanya dapat dibatalkan saat masih menunggu konfirmasi.");
  }

  refreshDashboard(bookingId);
  return success("Booking berhasil dibatalkan.");
}

/**
 * Cosplayer MENGKLAIM sudah membayar. Status pembayaran tetap 'menunggu' —
 * pelunasan hanya lewat admin (adminVerifyPayment) atau webhook gateway yang
 * signature-nya tervalidasi. Dulu aksi ini langsung memanggil
 * markDummyFullPaymentPaid sehingga cosplayer bisa melunasi booking sendiri.
 */
export async function confirmCosplayerPayment(
  _previous: DashboardActionState,
  formData: FormData,
): Promise<DashboardActionState> {
  const viewer = await requireAuth();
  if (viewer.role !== "cosplayer") return failure("Aksi ini hanya tersedia untuk cosplayer.");
  const bookingId = readId(formData, "bookingId");
  if (!bookingId) return failure("ID booking tidak valid.");

  const admin = createAdminClient();
  const { data: booking, error: bookingError } = await admin
    .from("bookings")
    .select("id, status, payment_status, payment_claimed_at")
    .eq("id", bookingId)
    .eq("cosplayer_id", viewer.id)
    .maybeSingle();

  if (bookingError || !booking) return failure("Booking tidak ditemukan.");
  if (booking.payment_status === "dibayar") return success("Pembayaran booking ini sudah terverifikasi.");
  if (booking.status !== "dikonfirmasi") {
    return failure("Pembayaran dapat diklaim setelah kameko menerima booking.");
  }
  if (booking.payment_claimed_at) {
    return success("Klaim pembayaran sudah terkirim. Menunggu verifikasi admin.");
  }

  const { error: claimError } = await admin
    .from("bookings")
    .update({ payment_claimed_at: new Date().toISOString() })
    .eq("id", bookingId)
    .eq("cosplayer_id", viewer.id)
    .is("payment_claimed_at", null);

  if (claimError) {
    // Kolom belum ada (migrasi belum diterapkan): tetap beri pesan jelas.
    if (claimError.code === "42703" || claimError.code === "PGRST204") {
      return failure("Fitur klaim pembayaran belum tersedia. Hubungi admin.");
    }
    console.error("Gagal mencatat klaim pembayaran:", claimError);
    return failure("Klaim pembayaran belum dapat dikirim. Coba lagi.");
  }

  refreshDashboard(bookingId);
  return success("Klaim pembayaran terkirim. Kredit booking aktif setelah admin memverifikasi.");
}

export async function createCosplayerReview(
  _previous: DashboardActionState,
  formData: FormData,
): Promise<DashboardActionState> {
  const viewer = await requireAuth();
  if (viewer.role !== "cosplayer") return failure("Aksi ini hanya tersedia untuk cosplayer.");
  const bookingId = readId(formData, "bookingId");
  const rating = readRating(formData);
  const comment = readComment(formData);
  if (!bookingId) return failure("ID booking tidak valid.");
  if (!rating) return failure("Pilih rating dari 1 sampai 5.");
  if (comment === null) return failure("Komentar maksimal 2.000 karakter.");

  const supabase = await createClient();
  const { data: booking, error: bookingError } = await supabase
    .from("bookings")
    .select("id, kameko_id, status")
    .eq("id", bookingId)
    .eq("cosplayer_id", viewer.id)
    .maybeSingle();

  if (bookingError || !booking) return failure("Booking tidak ditemukan.");
  if (booking.status !== "selesai") {
    return failure("Ulasan hanya dapat ditulis setelah booking selesai.");
  }

  const { error } = await supabase.from("reviews").insert({
    booking_id: bookingId,
    reviewer_id: viewer.id,
    kameko_id: booking.kameko_id,
    rating,
    comment: comment || null,
  });

  if (error) {
    if (error.code === "23505") return failure("Booking ini sudah memiliki ulasan.");
    console.error("Gagal membuat ulasan:", error);
    return failure("Ulasan belum dapat disimpan. Coba lagi.");
  }

  // Fire-and-forget notification for review received
  notifyReviewReceived(bookingId, rating, comment, null);

  refreshDashboard(bookingId);
  revalidatePath(`/profil/kameko/${booking.kameko_id}`);
  return success("Ulasan berhasil ditambahkan.");
}

export async function updateCosplayerReview(
  _previous: DashboardActionState,
  formData: FormData,
): Promise<DashboardActionState> {
  const viewer = await requireAuth();
  if (viewer.role !== "cosplayer") return failure("Aksi ini hanya tersedia untuk cosplayer.");
  const reviewId = readId(formData, "reviewId");
  const rating = readRating(formData);
  const comment = readComment(formData);
  if (!reviewId) return failure("ID ulasan tidak valid.");
  if (!rating) return failure("Pilih rating dari 1 sampai 5.");
  if (comment === null) return failure("Komentar maksimal 2.000 karakter.");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("reviews")
    .update({ rating, comment: comment || null })
    .eq("id", reviewId)
    .eq("reviewer_id", viewer.id)
    .select("kameko_id")
    .maybeSingle();

  if (error) {
    console.error("Gagal memperbarui ulasan:", error);
    return failure("Ulasan belum dapat diperbarui. Coba lagi.");
  }
  if (!data) return failure("Ulasan tidak ditemukan.");

  refreshDashboard();
  revalidatePath(`/profil/kameko/${data.kameko_id}`);
  return success("Ulasan berhasil diperbarui.");
}

export async function deleteCosplayerReview(
  _previous: DashboardActionState,
  formData: FormData,
): Promise<DashboardActionState> {
  const viewer = await requireAuth();
  if (viewer.role !== "cosplayer") return failure("Aksi ini hanya tersedia untuk cosplayer.");
  const reviewId = readId(formData, "reviewId");
  if (!reviewId) return failure("ID ulasan tidak valid.");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("reviews")
    .delete()
    .eq("id", reviewId)
    .eq("reviewer_id", viewer.id)
    .select("kameko_id")
    .maybeSingle();

  if (error) {
    console.error("Gagal menghapus ulasan:", error);
    return failure("Ulasan belum dapat dihapus. Coba lagi.");
  }
  if (!data) return failure("Ulasan tidak ditemukan.");

  refreshDashboard();
  revalidatePath(`/profil/kameko/${data.kameko_id}`);
  return success("Ulasan berhasil dihapus.");
}

/**
 * Ambil item galeri untuk booking milik cosplayer.
 * Signed URL dibuat server-side (TTL 1 jam) lewat helper yang memverifikasi
 * keanggotaan booking dari sesi login, bukan dari id kiriman client.
 * image_url di DB adalah object path (contoh: galleries/<bookingId>/<file>).
 */
export async function getGalleryByBooking(
  bookingId: string,
): Promise<{
  ok: boolean;
  items?: CosplayerDashboardGalleryItem[];
  message?: string;
  /** Penyebab kegagalan yang bisa dibedakan UI (bukan pencocokan teks pesan). */
  reason?: "not_completed" | "error";
}> {
  const viewer = await requireAuth();
  if (viewer.role !== "cosplayer") {
    return { ok: false, message: "Aksi ini hanya untuk cosplayer.", reason: "error" };
  }

  const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!UUID_PATTERN.test(bookingId)) {
    return { ok: false, message: "ID booking tidak valid.", reason: "error" };
  }

  const admin = createAdminClient();

  // Verifikasi booking milik cosplayer & status selesai
  const { data: booking, error: bookingError } = await admin
    .from("bookings")
    .select("id, status, cosplayer_id")
    .eq("id", bookingId)
    .eq("cosplayer_id", viewer.id)
    .maybeSingle();

  if (bookingError || !booking) {
    return { ok: false, message: "Booking tidak ditemukan.", reason: "error" };
  }
  if (booking.status !== "selesai") {
    return {
      ok: false,
      message: "Galeri tersedia setelah sesi selesai.",
      reason: "not_completed",
    };
  }

  // Helper server-side: verifikasi pihak booking + normalisasi object path + signed URL 1 jam
  const galleryItems = await getGalleryWithSignedUrls(bookingId, 3600);
  if (!galleryItems) {
    return { ok: false, message: "Galeri belum dapat dimuat.", reason: "error" };
  }

  const items = galleryItems.map((item) => ({
    id: item.id,
    booking_id: item.booking_id,
    image_url: item.image_url, // object path asli, dipakai untuk derive ekstensi nama file
    signed_url: item.signed_url,
    is_edited: item.is_edited,
    created_at: item.created_at,
    expired: item.expired ?? false,
  }));

  return { ok: true, items };
}

/**
 * Ambil progress_note untuk booking milik cosplayer.
 */
export async function getBookingProgress(
  bookingId: string,
): Promise<{ ok: boolean; progressNote?: string | null; message?: string }> {
  const viewer = await requireAuth();
  if (viewer.role !== "cosplayer") return { ok: false, message: "Aksi ini hanya untuk cosplayer." };

  const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!UUID_PATTERN.test(bookingId)) return { ok: false, message: "ID booking tidak valid." };

  const supabase = await createClient();
  const { data: booking, error } = await supabase
    .from("bookings")
    .select("id, progress_note, cosplayer_id")
    .eq("id", bookingId)
    .eq("cosplayer_id", viewer.id)
    .maybeSingle();

  if (error) {
    console.error("Gagal mengambil progress:", error);
    return { ok: false, message: "Progress belum dapat dimuat." };
  }
  if (!booking) return { ok: false, message: "Booking tidak ditemukan." };

  return { ok: true, progressNote: booking.progress_note ?? null };
}

/**
 * Unggah item portofolio ke bucket portfolios dan simpan catatan ke tabel
 * cosplayer_portfolio_items.
 */
export async function createCosplayerPortfolioItem(
  _previous: DashboardActionState,
  formData: FormData,
): Promise<DashboardActionState> {
  const viewer = await requireAuth();
  if (viewer.role !== "cosplayer") return failure("Aksi ini hanya tersedia untuk cosplayer.");

  const title = readString(formData, "title");
  const characterName = readString(formData, "characterName");
  const file = formData.get("image") as File | null;

  if (!title) return failure("Judul portofolio wajib diisi.");
  if (title.length < 2 || title.length > 120) return failure("Judul harus 2–120 karakter.");
  if (characterName && characterName.length > 120) return failure("Nama karakter maksimal 120 karakter.");
  if (!file || !(file as File).type.startsWith("image/")) {
    return failure("Pilih file gambar yang valid.");
  }
  if ((file as File).size > 10 * 1024 * 1024) {
    return failure("Maksimal ukuran file 10 MB.");
  }

  const arrayBuffer = await (file as File).arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const safeName = (file as File).name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${viewer.id}/${Date.now()}-${safeName}`;

  const admin = createAdminClient();
  const { error: uploadError } = await admin.storage
    .from("portfolios")
    .upload(path, buffer, {
      upsert: false,
      contentType: (file as File).type,
    });

  if (uploadError) {
    console.error("Gagal mengunggah portofolio:", uploadError);
    return failure("Gambar portofolio belum dapat diunggah. Coba lagi.");
  }

  const imageUrl = publicPortfolioUrl(path);
  if (!imageUrl) return failure("Konfigurasi penyimpanan gambar belum tersedia.");

  const { error } = await admin
    .from("cosplayer_portfolio_items")
    .insert({
      cosplayer_id: viewer.id,
      title,
      character_name: characterName || null,
      image_url: imageUrl,
    })
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Gagal menyimpan item portofolio:", error);
    await admin.storage.from("portfolios").remove([path]);
    return failure("Item portofolio belum dapat disimpan. Coba lagi.");
  }

  refreshDashboard();
  revalidatePath(`/profil/cosplayer/${viewer.handle}`);
  return success("Item portofolio berhasil ditambahkan.");
}

export async function updateCosplayerPortfolioItem(
  _previous: DashboardActionState,
  formData: FormData,
): Promise<DashboardActionState> {
  const viewer = await requireAuth();
  if (viewer.role !== "cosplayer") return failure("Aksi ini hanya tersedia untuk cosplayer.");

  const portfolioId = readId(formData, "portfolioId");
  const title = readString(formData, "title");
  const characterName = readString(formData, "characterName");
  const file = formData.get("image") as File | null;

  if (!portfolioId) return failure("ID portofolio tidak valid.");
  if (!title) return failure("Judul portofolio wajib diisi.");
  if (title.length < 2 || title.length > 120) return failure("Judul harus 2–120 karakter.");
  if (characterName && characterName.length > 120) return failure("Nama karakter maksimal 120 karakter.");

  const admin = createAdminClient();

  let newImageUrl: string | null = null;
  let newPath: string | null = null;

  if (file && file.size > 0) {
    if (!(file as File).type.startsWith("image/")) {
      return failure("Pilih file gambar yang valid.");
    }
    if ((file as File).size > 10 * 1024 * 1024) {
      return failure("Maksimal ukuran file 10 MB.");
    }

    const arrayBuffer = await (file as File).arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const safeName = (file as File).name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `${viewer.id}/${Date.now()}-${safeName}`;

    const { error: uploadError } = await admin.storage
      .from("portfolios")
      .upload(path, buffer, {
        upsert: false,
        contentType: (file as File).type,
      });

    if (uploadError) {
      console.error("Gagal mengunggah portofolio:", uploadError);
      return failure("Gambar portofolio belum dapat diunggah. Coba lagi.");
    }

    newImageUrl = publicPortfolioUrl(path);
    if (!newImageUrl) return failure("Konfigurasi penyimpanan gambar belum tersedia.");
    newPath = path;
  }

  // Get current image_url for cleanup if new image uploaded
  let oldImageUrl: string | null = null;
  if (newImageUrl) {
    const { data: oldRow } = await admin
      .from("cosplayer_portfolio_items")
      .select("image_url")
      .eq("id", portfolioId)
      .eq("cosplayer_id", viewer.id)
      .maybeSingle();
    oldImageUrl = oldRow?.image_url ?? null;
  }

  const { data, error } = await admin
    .from("cosplayer_portfolio_items")
    .update({
      title,
      character_name: characterName || null,
      ...(newImageUrl ? { image_url: newImageUrl } : {}),
    })
    .eq("id", portfolioId)
    .eq("cosplayer_id", viewer.id)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Gagal memperbarui item portofolio:", error);
    if (newPath) await admin.storage.from("portfolios").remove([newPath]);
    return failure("Item portofolio belum dapat diperbarui. Coba lagi.");
  }
  if (!data) return failure("Item portofolio tidak ditemukan.");

  // Cleanup old image if new one uploaded
  if (oldImageUrl && newImageUrl) {
    const oldPath = ownedPortfolioPath(oldImageUrl, viewer.id);
    if (oldPath) await admin.storage.from("portfolios").remove([oldPath]);
  }

  refreshDashboard();
  revalidatePath(`/profil/cosplayer/${viewer.handle}`);
  return success("Item portofolio berhasil diperbarui.");
}

export async function toggleCosplayerPortfolioPin(
  _previous: DashboardActionState,
  formData: FormData,
): Promise<DashboardActionState> {
  const viewer = await requireAuth();
  if (viewer.role !== "cosplayer") return failure("Aksi ini hanya tersedia untuk cosplayer.");

  const portfolioId = readId(formData, "portfolioId");
  if (!portfolioId) return failure("ID portofolio tidak valid.");

  const admin = createAdminClient();
  const { data: row, error: fetchError } = await admin
    .from("cosplayer_portfolio_items")
    .select("id, is_pinned")
    .eq("id", portfolioId)
    .eq("cosplayer_id", viewer.id)
    .maybeSingle();

  if (fetchError || !row) return failure("Item portofolio tidak ditemukan. Pastikan migrasi sematan sudah diterapkan.");

  const nextPinned = !(row as { is_pinned?: boolean }).is_pinned;

  if (nextPinned) {
    const { error: unpinError } = await admin
      .from("cosplayer_portfolio_items")
      .update({ is_pinned: false, pinned_at: null })
      .eq("cosplayer_id", viewer.id)
      .eq("is_pinned", true);

    if (unpinError) {
      console.error("Gagal melepas sematan portofolio lain:", unpinError);
      return failure("Sematan belum dapat diperbarui. Coba lagi.");
    }
  }

  const { error } = await admin
    .from("cosplayer_portfolio_items")
    .update({
      is_pinned: nextPinned,
      pinned_at: nextPinned ? new Date().toISOString() : null,
    })
    .eq("id", portfolioId)
    .eq("cosplayer_id", viewer.id);

  if (error) {
    console.error("Gagal memperbarui sematan portofolio:", error);
    return failure("Sematan belum dapat diperbarui. Coba lagi.");
  }

  refreshDashboard();
  revalidatePath("/");
  revalidatePath(`/profil/cosplayer/${viewer.handle}`);
  return success(
    nextPinned
      ? "Foto disematkan ke galeri beranda."
      : "Sematan foto dilepas.",
  );
}

export async function deleteCosplayerPortfolioItem(
  _previous: DashboardActionState,
  formData: FormData,
): Promise<DashboardActionState> {
  const viewer = await requireAuth();
  if (viewer.role !== "cosplayer") return failure("Aksi ini hanya tersedia untuk cosplayer.");

  const portfolioId = readId(formData, "portfolioId");
  if (!portfolioId) return failure("ID portofolio tidak valid.");

  const admin = createAdminClient();
  const { data: row, error: fetchError } = await admin
    .from("cosplayer_portfolio_items")
    .select("image_url")
    .eq("id", portfolioId)
    .eq("cosplayer_id", viewer.id)
    .maybeSingle();

  if (fetchError || !row) {
    return failure("Item portofolio tidak ditemukan.");
  }

  const imageUrl = String((row as Record<string, unknown>).image_url ?? "");

  // Hapus dari storage hanya bila path-nya milik user ini (cegah IDOR).
  const storagePath = ownedPortfolioPath(imageUrl, viewer.id);
  if (storagePath) {
    await admin.storage.from("portfolios").remove([storagePath]);
  }

  const { error } = await admin
    .from("cosplayer_portfolio_items")
    .delete()
    .eq("id", portfolioId)
    .eq("cosplayer_id", viewer.id)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Gagal menghapus item portofolio:", error);
    return failure("Item portofolio belum dapat dihapus. Coba lagi.");
  }

  refreshDashboard();
  revalidatePath(`/profil/cosplayer/${viewer.handle}`);
  return success("Item portofolio berhasil dihapus.");
}

/**
 * ==========================================
 * COSPLAYER PROMOTION PURCHASE ACTIONS
 * ==========================================
 */

export type CosplayerPromotionPlan = {
  id: string;
  name: string;
  description: string | null;
  durationDays: number;
  priceCents: number;
};

export type CosplayerPromotionPurchaseState = {
  status: "idle" | "success" | "error";
  message: string | null;
  purchaseId?: string;
};

/**
 * Ambil daftar rencana promosi cosplayer yang aktif.
 */
export async function getCosplayerPromotionPlans(): Promise<Array<{
  id: string;
  name: string;
  description: string | null;
  durationDays: number;
  priceCents: number;
}>> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("cosplayer_promotion_plans")
    .select("id, name, description, duration_days, price_cents")
    .eq("is_active", true)
    .order("sort_order", { ascending: true });

  if (error) {
    console.error("Gagal mengambil rencana promosi cosplayer:", error);
    return [];
  }

  return (data ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    durationDays: p.duration_days,
    priceCents: p.price_cents,
  }));
}

/**
 * Cosplayer membuat pesanan beli promosi (status pending).
 * Langsung diarahkan ke halaman pembayaran QRIS dinamis.
 */
export async function createCosplayerPromotionPurchase(
  _prev: { status: string; message: string | null; purchaseId?: string },
  formData: FormData,
): Promise<{ status: string; message: string | null; purchaseId?: string }> {
  const viewer = await requireAuth();
  if (viewer.role !== "cosplayer") {
    return { status: "error", message: "Hanya cosplayer yang dapat membeli promosi." };
  }

  const planId = String(formData.get("planId") ?? "").trim();
  if (!planId) return { status: "error", message: "Rencana promosi tidak valid." };

  // Validasi plan
  const admin = createAdminClient();
  const { data: plan, error: planError } = await admin
    .from("cosplayer_promotion_plans")
    .select("id, name, duration_days, price_cents")
    .eq("id", planId)
    .eq("is_active", true)
    .maybeSingle();

  if (planError || !plan) {
    return { status: "error", message: "Rencana promosi tidak ditemukan atau tidak aktif." };
  }

  // Cek apakah cosplayer sudah punya promosi aktif
  const { data: profile } = await admin
    .from("profiles")
    .select("cosplayer_promoted_until")
    .eq("id", viewer.id)
    .maybeSingle();

  if (profile?.cosplayer_promoted_until && new Date(profile.cosplayer_promoted_until) > new Date()) {
    return { status: "error", message: "Anda sudah memiliki promosi aktif. Tunggu sampai masa promosi berakhir sebelum membeli baru." };
  }

  // Buat pesanan pembelian (pending)
  const { data: purchase, error: purchaseError } = await admin
    .from("cosplayer_promotion_purchases")
    .insert({
      cosplayer_id: viewer.id,
      plan_id: plan.id,
      duration_days: plan.duration_days,
      price_cents: plan.price_cents,
      status: "pending",
      payment_method: "qris",
    })
    .select("id")
    .single();

  if (purchaseError || !purchase) {
    console.error("Gagal membuat pesanan promosi cosplayer:", purchaseError);
    return { status: "error", message: "Gagal membuat pesanan promosi. Coba lagi." };
  }

  revalidatePath("/dashboard/cosplayer");
  // Langsung arahkan ke halaman pembayaran QRIS dinamis (pola yang sama
  // dengan pembayaran booking dan promosi kameko).
  redirect(`/dashboard/cosplayer/promosi/${purchase.id}/bayar`);
}

/**
 * Admin memverifikasi pembayaran promosi cosplayer.
 * Setelah diverifikasi, update profiles.cosplayer_promoted_until & cosplayer_promoted_since.
 */
export async function adminVerifyCosplayerPromotionPayment(
  _prev: { status: string; message: string | null },
  formData: FormData,
): Promise<{ status: string; message: string | null }> {
  const viewer = await requireAuth();
  if (viewer.role !== "admin") {
    return { status: "error", message: "Hanya admin yang dapat memverifikasi pembayaran promosi." };
  }

  const purchaseId = String(formData.get("purchaseId") ?? "").trim();
  if (!purchaseId) return { status: "error", message: "ID pembelian tidak valid." };

  // Satu transaksi: status pembelian + kolom promosi di profil. Sukses hanya
  // dilaporkan kalau profil benar-benar sudah aktif.
  const activation = await activatePromotionPurchase("cosplayer", purchaseId);
  if (!activation.ok) {
    return { status: "error", message: activation.message };
  }

  revalidatePath("/dashboard/cosplayer");
  revalidatePath("/admin");
  return { status: "success", message: activation.message };
}

/**
 * Admin menolak klaim pembayaran promosi cosplayer. Alasan wajib diisi dan
 * disimpan agar cosplayer tahu kenapa klaimnya tidak diaktifkan.
 */
export async function adminRejectCosplayerPromotionPayment(
  _prev: { status: string; message: string | null },
  formData: FormData,
): Promise<{ status: string; message: string | null }> {
  const viewer = await requireAuth();
  if (viewer.role !== "admin") {
    return { status: "error", message: "Hanya admin yang dapat menolak klaim promosi." };
  }

  const purchaseId = String(formData.get("purchaseId") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();
  if (!purchaseId) return { status: "error", message: "ID pembelian tidak valid." };
  if (reason.length < 5) {
    return { status: "error", message: "Alasan penolakan wajib diisi, minimal 5 karakter." };
  }
  if (reason.length > 300) {
    return { status: "error", message: "Alasan penolakan maksimal 300 karakter." };
  }

  const admin = createAdminClient();
  const { data: purchase, error: readError } = await admin
    .from("cosplayer_promotion_purchases")
    .select("id, status")
    .eq("id", Number(purchaseId))
    .maybeSingle();

  if (readError) return { status: "error", message: "Klaim tidak dapat dibaca. Coba lagi." };
  if (!purchase) return { status: "error", message: "Data pembelian tidak ditemukan." };
  if (purchase.status === "paid") {
    return {
      status: "error",
      message: "Pembelian ini sudah aktif. Penolakan hanya untuk klaim yang belum diverifikasi.",
    };
  }

  const { error } = await admin
    .from("cosplayer_promotion_purchases")
    .update({
      status: "rejected",
      rejection_reason: reason,
      updated_at: new Date().toISOString(),
    })
    .eq("id", Number(purchaseId));

  if (error) {
    console.error("Gagal menolak klaim promosi cosplayer:", error);
    return { status: "error", message: "Klaim belum dapat ditolak. Coba lagi." };
  }

  revalidatePath("/dashboard/cosplayer");
  revalidatePath("/admin");
  return { status: "success", message: `Klaim ditolak. Alasan: ${reason}` };
}

/**
 * Cosplayer mengonfirmasi bahwa pembayaran QRIS promosi sudah dilakukan.
 * Hanya MENGKLAIM: status tetap 'pending' + simpan kode referensi.
 * Aktivasi promosi dilakukan admin lewat verifikasi (adminVerifyCosplayerPromotionPayment).
 */
export async function confirmCosplayerPromotionPayment(
  formData: FormData,
): Promise<void> {
  const backWithError = (id: string, message: string): never =>
    redirect(`/dashboard/cosplayer/promosi/${id}/bayar?error=${encodeURIComponent(message)}`);

  const viewer = await requireAuth();
  if (viewer.role !== "cosplayer") backWithError("0", "Hanya cosplayer yang dapat mengonfirmasi.");

  const purchaseId = String(formData.get("purchaseId") ?? "").trim();
  if (!purchaseId) backWithError("0", "ID pembelian tidak valid.");

  const admin = createAdminClient();

  const { data: purchase, error: purchaseError } = await admin
    .from("cosplayer_promotion_purchases")
    .select("id, cosplayer_id, plan_id, duration_days, price_cents, status, payment_ref")
    .eq("id", Number(purchaseId))
    .maybeSingle();

  if (purchaseError || !purchase) {
    return backWithError(purchaseId, "Data pembelian tidak ditemukan.");
  }
  if (purchase.cosplayer_id !== viewer.id) {
    return backWithError(purchaseId, "Anda tidak memiliki akses ke pembelian ini.");
  }
  // Sudah diklaim (pending + kode ref) atau sudah diaktifkan admin.
  if (purchase.status !== "pending" || purchase.payment_ref) {
    redirect(`/dashboard/cosplayer?tab=promosi&promo=${purchase.id}`);
  }

  // Hanya MENGKLAIM transfer. Status tetap 'pending'; admin yang mengaktifkan.
  const { error: updatePurchaseError } = await admin
    .from("cosplayer_promotion_purchases")
    .update({
      payment_method: "qris",
      payment_ref: `KPC-${String(purchase.id).padStart(6, "0")}`,
    })
    .eq("id", purchase.id);

  if (updatePurchaseError) {
    return backWithError(purchaseId, "Gagal mencatat konfirmasi pembayaran.");
  }

  revalidatePath("/dashboard/cosplayer");
  redirect(`/dashboard/cosplayer?tab=promosi&promo=${purchase.id}`);
}

/**
 * Cosplayer melihat riwayat pembelian promosi.
 */
export async function getMyCosplayerPromotionPurchases(): Promise<Array<{
  id: string;
  planName: string;
  durationDays: number;
  priceCents: number;
  status: string;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
}>> {
  const viewer = await requireAuth();
  if (viewer.role !== "cosplayer") return [];

  const admin = createAdminClient();

  const { data, error } = await admin
    .from("cosplayer_promotion_purchases")
    .select(`
      id,
      duration_days,
      price_cents,
      status,
      started_at,
      ended_at,
      created_at,
      cosplayer_promotion_plans!inner(name)
    `)
    .eq("cosplayer_id", viewer.id)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) {
    console.error("Gagal mengambil riwayat promosi cosplayer:", error);
    return [];
  }

  return (data ?? []).map((p) => {
    const plan = p.cosplayer_promotion_plans as { name: string } | { name: string }[] | null;
    return {
      id: p.id,
      planName: (() => { const n = Array.isArray(plan) ? plan[0]?.name : plan?.name; return n ?? "Unknown"; })(),
      durationDays: p.duration_days,
      priceCents: p.price_cents,
      status: p.status,
      startedAt: p.started_at,
      endedAt: p.ended_at,
      createdAt: p.created_at,
    };
  });
}