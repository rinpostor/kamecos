"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import { requireAuth } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { ownedAvatarUrl } from "@/lib/storage/avatar";
import type {
  DashboardReviewType,
  DashboardGalleryType,
} from "./types";
import type { KamekoActionState } from "./types";
import {
  notifyBookingStatusChanged,
  notifySessionStarted,
  notifyGalleryReady,
  notifyReviewReceived,
} from "@/lib/notifications";
import {
  createGallerySignedUrl,
  getObjectPathFromImageUrl,
} from "@/lib/storage/gallery";
import { activatePromotionPurchase } from "@/lib/payment/promotion-activation";

const DASHBOARD_PATH = "/dashboard/kameko";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function failure(message: string): KamekoActionState {
  return { status: "error", message };
}

function success(message: string): KamekoActionState {
  return { status: "success", message };
}

function readId(formData: FormData, key: string) {
  const value = String(formData.get(key) ?? "");
  return UUID_PATTERN.test(value) ? value : null;
}

function readString(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

async function requireKameko() {
  const viewer = await requireAuth();
  if (viewer.role !== "kameko") {
    redirect("/login");
  }
  return viewer;
}

function refreshDashboard() {
  revalidatePath(DASHBOARD_PATH);
}

/**
 * Base URL aplikasi untuk link yang dikirim ke pengguna (chain APP_URL).
 * BUKAN host Supabase.
 */
function appBaseUrl() {
  const url = (
    process.env.APP_URL ??
    process.env.NEXT_PUBLIC_APP_URL ??
    process.env.NEXT_PUBLIC_SITE_URL ??
    "http://localhost:3000"
  ) as string;
  return url.replace(/\/$/, "");
}

function publicPortfolioUrl(path: string) {
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  if (!baseUrl) return null;
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  return `${baseUrl}/storage/v1/object/public/portfolios/${encodedPath}`;
}

/**
 * Ambil object path portofolio HANYA bila objeknya di folder milik user.
 *
 * image_url berasal dari DB, tetapi dihapus memakai service_role (bypass RLS).
 * Tanpa validasi ini, image_url yang menunjuk folder pengguna lain bisa dipakai
 * untuk menghapus berkas orang lain (IDOR).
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

/**
 * Perbarui status booking. Hanya kameko pemilik booking yang boleh mengubah,
 * dan transisi sesuai alur yang diminta: terima/tolak, tandai dibayar, mulai
 * sesi, selesai.
 */
export async function updateBookingStatus(
  _previous: KamekoActionState,
  formData: FormData,
): Promise<KamekoActionState> {
  const viewer = await requireKameko();
  const bookingId = readId(formData, "bookingId");
  const status = readString(formData, "status");
  if (!bookingId) return failure("ID booking tidak valid.");
  if (!status) return failure("Status tujuan tidak valid.");

  const allowed = new Set([
    "dikonfirmasi",
    "dibatalkan",
    "dibayar",
    "pemotretan",
    "selesai",
  ]);
  if (!allowed.has(status)) return failure("Status tujuan tidak dikenal.");

  const supabase = createAdminClient();
  const { data: booking, error: fetchError } = await supabase
    .from("bookings")
    .select("id, status, kameko_id, payment_status")
    .eq("id", bookingId)
    .maybeSingle();

  if (fetchError || !booking) return failure("Booking tidak ditemukan.");
  if (String(booking.kameko_id) !== viewer.id) {
    return failure("Anda bukan pemilik booking ini.");
  }

  const currentStatus = String(booking.status);
  const validTransitions: Record<string, string[]> = {
    menunggu_konfirmasi: ["dikonfirmasi", "dibatalkan"],
    dikonfirmasi: ["dibayar", "dibatalkan"],
    dibayar: ["pemotretan", "refund_diproses"],
    pemotretan: ["selesai", "refund_diproses"],
    refund_diproses: ["dikembalikan", "direfund"],
  };
  const targets = validTransitions[currentStatus];
  if (!targets || !targets.includes(status)) {
    return failure(
      `Booking dengan status ${currentStatus} tidak dapat diubah menjadi ${status}.`,
    );
  }

  // Sesi hanya boleh dimulai setelah pembayaran direkonsiliasi.
  if (status === "pemotretan" && String(booking.payment_status) !== "dibayar") {
    return failure("Sesi belum dapat dimulai: pembayaran belum terverifikasi.");
  }

  const update: Record<string, unknown> = { status };
  if (status === "dibayar") {
    // Kameko hanya boleh MENYALIN status setelah pembayaran benar-benar
    // direkonsiliasi (payment_status='dibayar' dari DB). Kameko tidak boleh
    // menulis payment_status sendiri — dulu aksi ini menandai lunas.
    if (String(booking.payment_status) !== "dibayar") {
      return failure(
        "Pembayaran belum terverifikasi. Status lunas hanya ditetapkan admin atau gateway.",
      );
    }
  }
  if (status === "dikonfirmasi") {
    update.confirmed_at = new Date().toISOString();
  }
  if (status === "selesai") {
    update.completed_at = new Date().toISOString();
  }

  const { error } = await supabase
    .from("bookings")
    .update(update)
    .eq("id", bookingId)
    .eq("kameko_id", viewer.id)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Gagal memperbarui status booking:", error);
    return failure("Status booking belum dapat diperbarui. Coba lagi.");
  }

  // Wallet kredit otomatis (payout ledger 0015/0019).
  // Syarat: booking selesai DAN pembayaran sudah direkonsiliasi (payment_status
  // 'dibayar' dari DB, bukan dari input). record_kameko_payout_credit sendiri
  // juga memvalidasi syarat ini di DB, jadi payout tidak bisa terjadi dari
  // pembayaran yang belum terverifikasi.
  if (status === "selesai") {
    const admin = createAdminClient();
    const { data: fresh } = await admin
      .from("bookings")
      .select("payment_status")
      .eq("id", bookingId)
      .maybeSingle();
    if (String(fresh?.payment_status ?? "") === "dibayar") {
      try {
        const { error: rpcError } = await admin.rpc("record_kameko_payout_credit", {
          p_booking_id: bookingId,
        });
        if (rpcError) {
          console.error("[wallet] gagal mencatat kredit payout saat booking selesai:", rpcError);
        }
      } catch (rpcErr) {
        console.error("[wallet] gagal mencatat kredit payout saat booking selesai:", rpcErr);
      }
    } else {
      console.warn(`[wallet] payout ditunda: booking ${bookingId} belum lunas terverifikasi`);
    }
  }

  // Fire-and-forget notifications based on new status
  if (status === "dikonfirmasi") {
    notifyBookingStatusChanged(bookingId, "booking_confirmed");
  } else if (status === "dibatalkan" && currentStatus === "menunggu_konfirmasi") {
    notifyBookingStatusChanged(bookingId, "booking_rejected");
  } else if (status === "pemotretan") {
    notifySessionStarted(bookingId);
  }

  refreshDashboard();
  return success("Status booking berhasil diperbarui.");
}

/**
 * Tambah slot ketersediaan kameko. Mencegah slot tumpang tindih pada tanggal
 * yang sama.
 */
export async function createAvailability(
  _previous: KamekoActionState,
  formData: FormData,
): Promise<KamekoActionState> {
  const viewer = await requireKameko();
  const slotDate = readString(formData, "slotDate");
  const startTime = readString(formData, "startTime");
  const endTime = readString(formData, "endTime");
  const note = readString(formData, "note").slice(0, 200);
  if (!slotDate || !startTime || !endTime) {
    return failure("Tanggal, jam mulai, dan jam selesai wajib diisi.");
  }

  // Atribut min pada <input type="date"> hanya penjagaan sisi klien;
  // permintaan langsung tetap bisa mengirim tanggal lampau.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(slotDate)) {
    return failure("Format tanggal tidak valid.");
  }
  const todayIso = new Date().toISOString().slice(0, 10);
  if (slotDate < todayIso) {
    return failure("Tanggal jadwal tidak boleh di masa lalu.");
  }

  const supabase = await createClient();
  const { data: existing, error: listError } = await supabase
    .from("availability")
    .select("start_time, end_time")
    .eq("kameko_id", viewer.id)
    .eq("slot_date", slotDate);

  if (listError) {
    console.error("Gagal memeriksa ketersediaan jadwal:", listError);
    return failure("Jadwal belum dapat disimpan. Coba lagi.");
  }

  const normalizedStart = startTime.length === 5 ? `${startTime}:00` : startTime;
  const normalizedEnd = endTime.length === 5 ? `${endTime}:00` : endTime;
  if (normalizedEnd <= normalizedStart) {
    return failure("Jam selesai harus setelah jam mulai.");
  }

  for (const row of existing ?? []) {
    const existsStart = String(row.start_time).slice(0, 5);
    const existsEnd = String(row.end_time).slice(0, 5);
    if (normalizedStart < existsEnd && existsStart < normalizedEnd) {
      return failure("Slot waktu tumpang tindih dengan jadwal yang sudah ada.");
    }
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from("availability")
    .insert({
      kameko_id: viewer.id,
      slot_date: slotDate,
      start_time: normalizedStart,
      end_time: normalizedEnd,
      is_booked: false,
      note: note || null,
    })
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Gagal menambahkan jadwal ketersediaan:", error);
    return failure("Jadwal belum dapat ditambahkan. Coba lagi.");
  }

  refreshDashboard();
  return success("Jadwal ketersediaan berhasil ditambahkan.");
}

export async function deleteAvailability(
  _previous: KamekoActionState,
  formData: FormData,
): Promise<KamekoActionState> {
  const viewer = await requireKameko();
  const availabilityId = readId(formData, "availabilityId");
  if (!availabilityId) return failure("ID jadwal tidak valid.");

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("availability")
    .delete()
    .eq("id", availabilityId)
    .eq("kameko_id", viewer.id)
    .select("is_booked")
    .maybeSingle();

  if (error) {
    console.error("Gagal menghapus jadwal ketersediaan:", error);
    return failure("Jadwal belum dapat dihapus. Coba lagi.");
  }
  if (!data) return failure("Jadwal tidak ditemukan.");
  if (data.is_booked) {
    return failure("Jadwal yang sudah dibooking tidak dapat dihapus.");
  }

  refreshDashboard();
  return success("Jadwal ketersediaan berhasil dihapus.");
}

/**
 * Unggah item portofolio ke bucket portfolios dan simpan catatan ke tabel
 * portfolio_items.
 */
export async function createPortfolioItem(
  _previous: KamekoActionState,
  formData: FormData,
): Promise<KamekoActionState> {
  const viewer = await requireKameko();
  const title = readString(formData, "title");
  const genre = readString(formData, "genre");
  const file = formData.get("image") as File | null;
  if (!title) return failure("Judul portofolio wajib diisi.");
  if (!genre) return failure("Genre portofolio wajib diisi.");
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
    .from("portfolio_items")
    .insert({
      kameko_id: viewer.id,
      title,
      genre,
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
  return success("Item portofolio berhasil ditambahkan.");
}

export async function updatePortfolioItem(
  _previous: KamekoActionState,
  formData: FormData,
): Promise<KamekoActionState> {
  const viewer = await requireKameko();
  const portfolioId = readId(formData, "portfolioId");
  const title = readString(formData, "title");
  const genre = readString(formData, "genre");
  if (!portfolioId) return failure("ID portofolio tidak valid.");
  if (!title) return failure("Judul portofolio wajib diisi.");
  if (!genre) return failure("Genre portofolio wajib diisi.");

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("portfolio_items")
    .update({ title, genre })
    .eq("id", portfolioId)
    .eq("kameko_id", viewer.id)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Gagal memperbarui item portofolio:", error);
    return failure("Item portofolio belum dapat diperbarui. Coba lagi.");
  }
  if (!data) return failure("Item portofolio tidak ditemukan.");

  refreshDashboard();
  return success("Item portofolio berhasil diperbarui.");
}

export async function deletePortfolioItem(
  _previous: KamekoActionState,
  formData: FormData,
): Promise<KamekoActionState> {
  const viewer = await requireKameko();
  const portfolioId = readId(formData, "portfolioId");
  if (!portfolioId) return failure("ID portofolio tidak valid.");

  const admin = createAdminClient();
  const { data: row, error: fetchError } = await admin
    .from("portfolio_items")
    .select("image_url")
    .eq("id", portfolioId)
    .eq("kameko_id", viewer.id)
    .maybeSingle();

  if (fetchError || !row) {
    return failure("Item portofolio tidak ditemukan.");
  }

  const imageUrl = String((row as Record<string, unknown>).image_url ?? "");
  // Hapus berkas hanya bila path-nya milik kameko ini (cegah IDOR).
  const storagePath = ownedPortfolioPath(imageUrl, viewer.id);
  if (storagePath) {
    await admin.storage.from("portfolios").remove([storagePath]);
  }

  const { error } = await admin
    .from("portfolio_items")
    .delete()
    .eq("id", portfolioId)
    .eq("kameko_id", viewer.id)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Gagal menghapus item portofolio:", error);
    return failure("Item portofolio belum dapat dihapus. Coba lagi.");
  }

  refreshDashboard()
  revalidatePath("/profil");
  return success("Item portofolio berhasil dihapus.");
}

/**
 * Perbarui profil kameko: nama, bio, kota, styles (genre), dan avatar.
 */
export async function updateKamekoProfile(
  _previous: KamekoActionState,
  formData: FormData,
): Promise<KamekoActionState> {
  const viewer = await requireKameko();
  const fullName = readString(formData, "fullName");
  const city = readString(formData, "city");
  const bio = readString(formData, "bio");
  const stylesRaw = readString(formData, "styles");
  const avatarUrl = readString(formData, "avatarUrl");

  if (fullName.length < 2 || fullName.length > 80) {
    return failure("Nama harus terdiri dari 2 sampai 80 karakter.");
  }
  if (city.length > 100) return failure("Nama kota maksimal 100 karakter.");
  if (bio.length > 1000) return failure("Bio maksimal 1.000 karakter.");

  const styles = stylesRaw
    ? stylesRaw.split(",").map((s) => s.trim()).filter(Boolean)
    : [];
  if (styles.length > 10) return failure("Maksimal 10 genre gaya pemotretan.");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .update({
      full_name: fullName,
      city: city || null,
      bio: bio || null,
      styles,
      avatar_url: ownedAvatarUrl(avatarUrl, viewer.id),
      updated_at: new Date().toISOString(),
    })
    .eq("id", viewer.id)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Gagal memperbarui profil kameko:", error);
    return failure("Profil belum dapat disimpan. Coba lagi.");
  }
  if (!data) return failure("Profil tidak ditemukan.");

  refreshDashboard();
  revalidatePath("/profil");
  return success("Profil berhasil diperbarui.");
}

/* ============================================================================
   REVIEW SYSTEM  -  Sisi Kameko
   ============================================================================ */

/**
 * Ambil semua ulasan untuk booking milik kameko yang login.
 * Dipakai oleh Server Component di halaman dashboard.
 */
export async function getReviewsForKameko(): Promise<{
  reviews: DashboardReviewType[];
  error: string | null;
}> {
  const viewer = await requireAuth();
  if (viewer.role !== "kameko") {
    return { reviews: [], error: "Akses hanya untuk kameko." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("reviews")
    .select(
      "id, booking_id, kameko_id, reviewer_id, rating, comment, reply, replied_at, created_at, "
      + "reviewer:profiles!reviews_reviewer_id_fkey(full_name, handle), "
      + "booking:bookings!reviews_booking_id_fkey(slot_date, kameko_id)"
    )
    .eq("kameko_id", viewer.id)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Gagal memuat ulasan kameko:", error);
    return { reviews: [], error: "Ulasan belum dapat dimuat." };
  }

  const reviews: DashboardReviewType[] = (
    (data ?? []) as unknown as Array<Record<string, unknown>>
  ).map(
    (row) => {
      const reviewer = (row.reviewer as Record<string, unknown> | null) ?? {};
      return {
        id: String(row.id),
        booking_id: String(row.booking_id),
        kameko_id: String(row.kameko_id),
        reviewer_id: String(row.reviewer_id),
        rating: Number(row.rating),
        comment: (row.comment as string | null) ?? null,
        reply: (row.reply as string | null) ?? null,
        replied_at: (row.replied_at as string | null) ?? null,
        created_at: String(row.created_at),
        cosplayer_name: (reviewer.full_name as string | null) ?? "Cosplayer",
        cosplayer_handle: (reviewer.handle as string | null) ?? null,
      };
    },
  );

  return { reviews, error: null };
}

/**
 * Balas ulasan cosplayer. Hanya kameko pemilik ulasan yang boleh membalas.
 */
export async function replyReview(
  _previous: KamekoActionState,
  formData: FormData,
): Promise<KamekoActionState> {
  const viewer = await requireKameko();
  const reviewId = readId(formData, "reviewId");
  const replyText = readString(formData, "reply");
  if (!reviewId) return failure("ID ulasan tidak valid.");
  if (!replyText) return failure("Balasan tidak boleh kosong.");
  if (replyText.length > 2000) return failure("Balasan maksimal 2.000 karakter.");

  const admin = createAdminClient();
  const { data: review, error: fetchError } = await admin
    .from("reviews")
    .select("id, kameko_id, booking_id, rating, comment")
    .eq("id", reviewId)
    .maybeSingle();

  if (fetchError || !review) {
    return failure("Ulasan tidak ditemukan.");
  }
  if (String(review.kameko_id) !== viewer.id) {
    return failure("Anda bukan pemilik ulasan ini.");
  }

  const { error } = await admin
    .from("reviews")
    .update({
      reply: replyText,
      replied_at: new Date().toISOString(),
    })
    .eq("id", reviewId)
    .eq("kameko_id", viewer.id)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Gagal membalas ulasan:", error);
    return failure("Balasan belum dapat disimpan. Coba lagi.");
  }

  // Fire-and-forget notification for review reply
  notifyReviewReceived(
    String(review.booking_id),
    Number(review.rating),
    review.comment as string | null,
    replyText
  );

  refreshDashboard();
  return success("Balasan ulasan berhasil dikirim.");
}

/* ============================================================================
   GALLERY HASIL  -  Sisi Kameko
   ============================================================================ */

/**
 * Ambil semua item galeri untuk booking milik kameko yang login.
 * Dipakai oleh Server Component di halaman dashboard.
 */
export async function getGalleryByBooking(): Promise<{
  gallery: DashboardGalleryType[];
  error: string | null;
}> {
  const viewer = await requireAuth();
  if (viewer.role !== "kameko") {
    return { gallery: [], error: "Akses hanya untuk kameko." };
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("gallery_items")
    .select(
      "id, booking_id, kameko_id, cosplayer_id, image_url, is_edited, created_at"
    )
    .eq("kameko_id", viewer.id)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Gagal memuat galeri kameko:", error);
    return { gallery: [], error: "Galeri belum dapat dimuat." };
  }

  // Generate signed URLs for each item
  const gallery: DashboardGalleryType[] = await Promise.all(
    (data ?? []).map(async (row) => {
      const objectPath = getObjectPathFromImageUrl(String(row.image_url));
      const signedUrl = objectPath
        ? await createGallerySignedUrl(objectPath, 3600)
        : null;
      return {
        id: String(row.id),
        booking_id: String(row.booking_id),
        kameko_id: String(row.kameko_id),
        cosplayer_id: String(row.cosplayer_id),
        image_url: String(row.image_url),
        signed_url: signedUrl,
        is_edited: Boolean(row.is_edited),
        created_at: String(row.created_at),
      };
    }),
  );

  return { gallery, error: null };
}

/**
 * Unggah beberapa gambar hasil sesi ke bucket galleries dan simpan ke tabel
 * gallery_items. Hanya booking dengan status 'selesai' yang diperbolehkan.
 * BATASAN: max 20 file per unggahan, total 50 MB, file maksimal 10 MB.
 * Gambar dikompres client-side sebelum upload (resize max 2560px, JPEG q=0.85).
 */
export async function uploadGalleryImages(
  _previous: KamekoActionState,
  formData: FormData,
): Promise<KamekoActionState> {
  const viewer = await requireKameko();
  const bookingId = readId(formData, "bookingId");
  const isEdited = String(formData.get("isEdited") ?? "false") === "true";
  const files = formData.getAll("images") as File[];

  if (!bookingId) return failure("ID booking tidak valid.");
  if (files.length === 0) return failure("Pilih setidaknya satu gambar.");
  if (files.length > 20) return failure("Maksimal 20 gambar per unggahan.");

  // Verifikasi total ukuran file (max 50 MB per batch)
  const totalSize = files.reduce((sum, f) => sum + f.size, 0);
  if (totalSize > 50 * 1024 * 1024) {
    return failure("Total ukuran file melebihi batas 50 MB per unggahan.");
  }

  // Verifikasi booking milik kameko dan status selesai
  const admin = createAdminClient();
  const { data: booking, error: bookingError } = await admin
    .from("bookings")
    .select("id, status, kameko_id, cosplayer_id")
    .eq("id", bookingId)
    .maybeSingle();

  if (bookingError || !booking) {
    return failure("Booking tidak ditemukan.");
  }
  if (String(booking.kameko_id) !== viewer.id) {
    return failure("Anda bukan pemilik booking ini.");
  }
  if (booking.status !== "selesai") {
    return failure("Galeri hasil hanya dapat diunggah setelah booking selesai.");
  }

  const uploaded: Array<{ id: string; image_path: string }> = [];
  const cleanupPaths: string[] = [];

  try {
    for (const file of files) {
      if (!file.type.startsWith("image/")) {
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        continue;
      }

      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const ext = safeName.split(".").pop() ?? "jpg";
      const baseName = safeName.replace(/\.[^/.]+$/, "");
      // Object path: galleries/<bookingId>/<timestamp>-<basename>-<uuid>.<ext>
      const path = `galleries/${bookingId}/${Date.now()}-${baseName}-${crypto.randomUUID()}.${ext}`;

      const { error: uploadError } = await admin.storage
        .from("galleries")
        .upload(path, buffer, {
          upsert: false,
          contentType: file.type,
        });

      if (uploadError) {
        console.error("Gagal mengunggah galeri:", uploadError);
        continue;
      }
      cleanupPaths.push(path);

      const { data: inserted, error: insertError } = await admin
        .from("gallery_items")
        .insert({
          booking_id: bookingId,
          kameko_id: viewer.id,
          cosplayer_id: booking.cosplayer_id ?? null,
          image_url: path, // Store OBJECT PATH, not full URL
          is_edited: isEdited,
        })
        .select("id, image_url")
        .maybeSingle();

      if (insertError || !inserted) {
        console.error("Gagal menyimpan catatan galeri:", insertError);
        continue;
      }

      uploaded.push({
        id: inserted.id,
        image_path: inserted.image_url,
      });
    }

    if (uploaded.length === 0) {
      // Hapus semua yang sudah diunggah jika tidak ada yang tersimpan
      if (cleanupPaths.length > 0) {
        await admin.storage.from("galleries").remove(cleanupPaths);
      }
      return failure("Gagal mengunggah gambar. Coba lagi.");
    }

    // Fire-and-forget notification for gallery ready.
    // Link ke halaman galeri di domain aplikasi (APP_URL chain), bukan host Supabase.
    notifyGalleryReady(
      bookingId,
      `${appBaseUrl()}/dashboard/cosplayer/galeri/${bookingId}`,
    );

    refreshDashboard();
    return success(`${uploaded.length} gambar berhasil diunggah ke galeri.`);
  } catch (err) {
    if (cleanupPaths.length > 0) {
      await admin.storage.from("galleries").remove(cleanupPaths).catch(() => {});
    }
    console.error("Gagal mengunggah galeri:", err);
    return failure("Gagal mengunggah gambar. Coba lagi.");
  }
}

/**
 * Hapus item galeri hasil dan berkas terkait dari bucket galleries.
 * image_url di DB sekarang adalah object path (contoh: galleries/<bookingId>/<file>).
 */
export async function deleteGalleryImage(
  _previous: KamekoActionState,
  formData: FormData,
): Promise<KamekoActionState> {
  const viewer = await requireKameko();
  const galleryId = readId(formData, "galleryId");
  if (!galleryId) return failure("ID galeri tidak valid.");

  const admin = createAdminClient();
  const { data: row, error: fetchError } = await admin
    .from("gallery_items")
    .select("image_url, kameko_id, booking_id")
    .eq("id", galleryId)
    .maybeSingle();

  if (fetchError || !row) {
    return failure("Item galeri tidak ditemukan.");
  }
  if (String(row.kameko_id) !== viewer.id) {
    return failure("Anda bukan pemilik item galeri ini.");
  }

  // image_url sekarang adalah object path (contoh: galleries/<bookingId>/<file>).
  // Hapus memakai service_role (bypass RLS), jadi path wajib divalidasi: harus
  // berada di folder booking item ini dan tanpa traversal. Tanpa ini, image_url
  // yang menunjuk berkas booking lain bisa dipakai menghapus file orang lain.
  const rawPath = String((row as Record<string, unknown>).image_url ?? "");
  const expectedPrefix = `galleries/${String(row.booking_id)}/`;
  const objectPath =
    rawPath.startsWith(expectedPrefix) &&
    !rawPath.includes("..") &&
    !rawPath.includes("\\") &&
    rawPath.length > expectedPrefix.length
      ? rawPath
      : null;

  // Hapus dari storage
  if (objectPath) {
    try {
      await admin.storage.from("galleries").remove([objectPath]);
    } catch {
      // gagal menghapus berkas storage tidak membatalkan hapus catatan
    }
  }

  const { error } = await admin
    .from("gallery_items")
    .delete()
    .eq("id", galleryId)
    .eq("kameko_id", viewer.id)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Gagal menghapus item galeri:", error);
    return failure("Item galeri belum dapat dihapus. Coba lagi.");
  }

  refreshDashboard();
  return success("Item galeri berhasil dihapus.");
}

/* ============================================================================
   PROGRESS TRACKING  -  Sisi Kameko
   ============================================================================ */

/**
 * Perbarui catatan progres booking saat status 'pemotretan'.
 * Alur: editing → revisi (maksimal sesuai paket) → selesai.
 */
export async function updateBookingProgress(
  _previous: KamekoActionState,
  formData: FormData,
): Promise<KamekoActionState> {
  const viewer = await requireKameko();
  const bookingId = readId(formData, "bookingId");
  const progress = readString(formData, "progress");
  if (!bookingId) return failure("ID booking tidak valid.");
  if (!progress) return failure("Progres tidak valid.");
  if (!["editing", "revisi", "selesai"].includes(progress)) {
    return failure("Progres tidak dikenal.");
  }

  const admin = createAdminClient();
  const { data: booking, error: bookingError } = await admin
    .from("bookings")
    .select("id, status, kameko_id, package_id, progress_note")
    .eq("id", bookingId)
    .maybeSingle();

  if (bookingError || !booking) {
    return failure("Booking tidak ditemukan.");
  }
  if (String(booking.kameko_id) !== viewer.id) {
    return failure("Anda bukan pemilik booking ini.");
  }
  if (booking.status !== "pemotretan") {
    return failure("Progres hanya dapat diperbarui saat booking sedang pemotretan.");
  }

  const currentProgress = String(booking.progress_note ?? "editing");
  const packageId = booking.package_id as string | null;

  // Validasi transisi progres
  if (progress === "revisi") {
    if (currentProgress !== "editing" && currentProgress !== "revisi") {
      return failure("Progres hanya dapat diatur ke revisi dari editing atau revisi.");
    }
    // Hitung revisi yang telah dilakukan (berdasarkan progress_note saat ini)
    const revisiCount = currentProgress === "revisi" ? 1 : 0;

    let maxRevisi = 1;
    if (packageId) {
      const { data: pkg } = await admin
        .from("packages")
        .select("revisions")
        .eq("id", packageId)
        .maybeSingle();
      if (pkg && pkg.revisions != null) {
        maxRevisi = Number(pkg.revisions);
      }
    }
    if (revisiCount >= maxRevisi && maxRevisi > 0) {
      return failure(`Maksimal ${maxRevisi} kali revisi untuk paket ini.`);
    }
  } else if (progress === "selesai") {
    if (currentProgress !== "editing" && currentProgress !== "revisi") {
      return failure("Progres hanya dapat diselesaikan dari editing atau revisi.");
    }
  } else if (progress === "editing") {
    if (currentProgress !== "revisi") {
      return failure("Progres editing hanya dapat diatur setelah revisi.");
    }
  }

  const { error } = await admin
    .from("bookings")
    .update({
      progress_note: progress,
      ...(progress === "selesai" ? { completed_at: new Date().toISOString() } : {}),
    })
    .eq("id", bookingId)
    .eq("kameko_id", viewer.id)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Gagal memperbarui progres booking:", error);
    return failure("Progres booking belum dapat diperbarui. Coba lagi.");
  }

  refreshDashboard();
  return success(`Progres booking berhasil diperbarui menjadi ${progress}.`);
}

/**
 * ==========================================
 * PROMOSI PURCHASE ACTIONS
 * ==========================================
 */

export type PromotionPlan = {
  id: string;
  name: string;
  description: string | null;
  durationDays: number;
  priceCents: number;
};

export type PromotionPurchaseState = {
  status: "idle" | "success" | "error";
  message: string | null;
  purchaseId?: string;
};

/**
 * Ambil daftar rencana promosi yang aktif.
 */
export async function getPromotionPlans(): Promise<PromotionPlan[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("promotion_plans")
    .select("id, name, description, duration_days, price_cents")
    .eq("is_active", true)
    .order("sort_order", { ascending: true });

  if (error) {
    console.error("Gagal mengambil rencana promosi:", error);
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
 * Kameko membuat pesanan beli promosi (status pending).
 * Pembayaran diverifikasi admin secara manual.
 */
export async function createPromotionPurchase(
  _prev: PromotionPurchaseState,
  formData: FormData,
): Promise<PromotionPurchaseState> {
  const viewer = await requireKameko();
  const planId = readString(formData, "planId");

  if (!planId) return { status: "error", message: "Rencana promosi tidak valid." };

  // Validasi plan
  const admin = createAdminClient();
  const { data: plan, error: planError } = await admin
    .from("promotion_plans")
    .select("id, name, duration_days, price_cents")
    .eq("id", planId)
    .eq("is_active", true)
    .maybeSingle();

  if (planError || !plan) {
    return { status: "error", message: "Rencana promosi tidak ditemukan atau tidak aktif." };
  }

  // Cek apakah kameko eligible untuk promosi
  const { data: eligible } = await admin
    .rpc("kameko_promotion_eligible", { profile_id: viewer.id });
  if (!eligible) {
    return {
      status: "error",
      message: "Anda belum memenuhi syarat promosi: profil harus terverifikasi, punya portofolio minimal 1 item, dan tidak ada booking sengketa.",
    };
  }

  // Cek apakah sudah ada promosi aktif
  const { data: profile } = await admin
    .from("profiles")
    .select("promoted_until")
    .eq("id", viewer.id)
    .maybeSingle();

  if (profile?.promoted_until && new Date(profile.promoted_until) > new Date()) {
    return { status: "error", message: "Anda sudah memiliki promosi aktif. Tunggu sampai masa promosi berakhir sebelum membeli baru." };
  }

  // Buat pesanan pembelian (pending)
  const { data: purchase, error: purchaseError } = await admin
    .from("promotion_purchases")
    .insert({
      kameko_id: viewer.id,
      plan_id: plan.id,
      duration_days: plan.duration_days,
      price_cents: plan.price_cents,
      status: "pending",
      payment_method: "qris",
    })
    .select("id")
    .single();

  if (purchaseError || !purchase) {
    console.error("Gagal membuat pesanan promosi:", purchaseError);
    return { status: "error", message: "Gagal membuat pesanan promosi. Coba lagi." };
  }

  revalidatePath("/dashboard/kameko");
  // Langsung arahkan ke halaman pembayaran QRIS dinamis (pola yang sama
  // dengan pembayaran booking) alih-alih minta transfer manual.
  redirect(`/dashboard/kameko/promosi/${purchase.id}/bayar`);
}

/**
 * Admin memverifikasi pembayaran promosi.
 * Setelah diverifikasi, update profiles.promoted_until & promoted_since.
 */
export async function adminVerifyPromotionPayment(
  _prev: KamekoActionState,
  formData: FormData,
): Promise<KamekoActionState> {
  const viewer = await requireAuth();
  if (viewer.role !== "admin") {
    return { status: "error", message: "Hanya admin yang dapat memverifikasi pembayaran promosi." };
  }

  const purchaseId = readString(formData, "purchaseId");
  if (!purchaseId) return { status: "error", message: "ID pembelian tidak valid." };

  // Satu transaksi: status pembelian + kolom promosi di profil. Tidak pernah
  // melaporkan sukses hanya karena purchase sudah 'paid' (itu bug lama: profil
  // bisa tetap nonaktif padahal user sudah membayar).
  const activation = await activatePromotionPurchase("kameko", purchaseId);
  if (!activation.ok) {
    return { status: "error", message: activation.message };
  }

  revalidatePath("/dashboard/kameko");
  revalidatePath("/admin");
  return { status: "success", message: activation.message };
}

/**
 * Admin menolak klaim pembayaran promosi kameko. Alasan wajib diisi dan
 * disimpan agar pembeli tahu kenapa klaimnya tidak diaktifkan.
 */
export async function adminRejectPromotionPayment(
  _prev: KamekoActionState,
  formData: FormData,
): Promise<KamekoActionState> {
  const viewer = await requireAuth();
  if (viewer.role !== "admin") {
    return { status: "error", message: "Hanya admin yang dapat menolak klaim promosi." };
  }

  const purchaseId = readString(formData, "purchaseId");
  const reason = readString(formData, "reason");
  if (!purchaseId) return { status: "error", message: "ID pembelian tidak valid." };
  if (reason.length < 5) {
    return { status: "error", message: "Alasan penolakan wajib diisi, minimal 5 karakter." };
  }
  if (reason.length > 300) {
    return { status: "error", message: "Alasan penolakan maksimal 300 karakter." };
  }

  const admin = createAdminClient();
  const { data: purchase, error: readError } = await admin
    .from("promotion_purchases")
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
    .from("promotion_purchases")
    .update({
      status: "rejected",
      rejection_reason: reason,
      updated_at: new Date().toISOString(),
    })
    .eq("id", Number(purchaseId));

  if (error) {
    console.error("Gagal menolak klaim promosi:", error);
    return { status: "error", message: "Klaim belum dapat ditolak. Coba lagi." };
  }

  revalidatePath("/dashboard/kameko");
  revalidatePath("/admin");
  return { status: "success", message: `Klaim ditolak. Alasan: ${reason}` };
}

/**
 * Kameko mengonfirmasi bahwa pembayaran QRIS promosi sudah dilakukan.
 * Mengaktifkan promosi langsung setelah konfirmasi (pola booking).
 */
export async function confirmPromotionPayment(
  formData: FormData,
): Promise<void> {
  const backWithError = (id: string, message: string): never =>
    redirect(`/dashboard/kameko/promosi/${id}/bayar?error=${encodeURIComponent(message)}`);

  const viewer = await requireKameko();
  const purchaseId = readString(formData, "purchaseId");
  if (!purchaseId) backWithError("0", "ID pembelian tidak valid.");

  const admin = createAdminClient();

  // Ambil data pembelian & pastikan milik kameko ini
  const { data: purchase, error: purchaseError } = await admin
    .from("promotion_purchases")
    .select("id, kameko_id, plan_id, duration_days, price_cents, status, payment_ref")
    .eq("id", Number(purchaseId))
    .maybeSingle();

  if (purchaseError || !purchase) {
    return backWithError(purchaseId, "Data pembelian tidak ditemukan.");
  }
  if (purchase.kameko_id !== viewer.id) {
    return backWithError(purchaseId, "Anda tidak memiliki akses ke pembelian ini.");
  }
  // Sudah diklaim (pending dengan kode ref) atau sudah diaktifkan admin.
  if (purchase.status !== "pending" || purchase.payment_ref) {
    redirect(`/dashboard/kameko?tab=promosi&promo=${purchase.id}`);
  }

  // Kameko hanya MENGKLAIM bahwa transfer sudah dilakukan. Status tetap
  // 'pending'; aktivasi promosi dilakukan admin lewat verifikasi.
  const { error: updatePurchaseError } = await admin
    .from("promotion_purchases")
    .update({
      payment_method: "qris",
      payment_ref: `KMP-${String(purchase.id).padStart(6, "0")}`,
    })
    .eq("id", purchase.id);

  if (updatePurchaseError) {
    return backWithError(purchaseId, "Gagal mencatat konfirmasi pembayaran.");
  }

  refreshDashboard();
  redirect(`/dashboard/kameko?tab=promosi&promo=${purchase.id}`);
}

/**
 * Kameko melihat riwayat pembelian promosi.
 */
export async function getMyPromotionPurchases(): Promise<Array<{
  id: string;
  planName: string;
  durationDays: number;
  priceCents: number;
  status: string;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
}>> {
  const viewer = await requireKameko();
  const admin = createAdminClient();

  const { data, error } = await admin
    .from("promotion_purchases")
    .select(`
      id,
      duration_days,
      price_cents,
      status,
      started_at,
      ended_at,
      created_at,
      promotion_plans!inner(name)
    `)
    .eq("kameko_id", viewer.id)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) {
    console.error("Gagal mengambil riwayat promosi:", error);
    return [];
  }

  return (data ?? []).map((p) => {
    const plan = p.promotion_plans as { name: string } | { name: string }[] | null;
    const planName = Array.isArray(plan) ? plan[0]?.name : plan?.name;
    return {
      id: p.id,
      planName: planName ?? "Unknown",
      durationDays: p.duration_days,
      priceCents: p.price_cents,
      status: p.status,
      startedAt: p.started_at,
      endedAt: p.ended_at,
      createdAt: p.created_at,
    };
  });
}

/* ============================================================================
   BANK ACCOUNT UPDATE - Sisi Kameko
   ============================================================================ */

/**
 * Update rekening bank untuk payout. Hanya dapat diubah oleh kameko yang
 * login. Rekening tidak boleh kosong bila ingin menerima payout.
 */
export async function updateBankDetails(
  _previous: KamekoActionState,
  formData: FormData,
): Promise<KamekoActionState> {
  const viewer = await requireKameko();
  const bankName = readString(formData, "bankName");
  const bankAccountName = readString(formData, "bankAccountName");
  const bankAccountNumber = readString(formData, "bankAccountNumber");

  // Validasi input
  if (bankAccountNumber.length < 5 || bankAccountNumber.length > 50) {
    return failure("Nomor rekening harus antara 5 dan 50 digit.");
  }
  if (bankAccountName.length > 100) {
    return failure("Nama pemilik rekening maksimal 100 karakter.");
  }
  if (bankName.length > 50) {
    return failure("Nama bank maksimal 50 karakter.");
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      bank_name: bankName || null,
      bank_account_number: bankAccountNumber || null,
      bank_account_name: bankAccountName || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", viewer.id)
    .eq("role", "kameko");

  if (error) {
    console.error("Gagal memperbarui rekening bank:", error);
    return failure("Rekening bank belum dapat diperbarui. Coba lagi.");
  }

  revalidatePath("/dashboard/kameko");
  return success("Nomor rekening bank berhasil disimpan.");
}