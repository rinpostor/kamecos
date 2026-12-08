import { createAdminClient } from "@/lib/supabase/admin";

export type NotificationEvent =
  | "booking_created"
  | "booking_confirmed"
  | "booking_rejected"
  | "payment_received"
  | "session_started"
  | "gallery_ready"
  | "review_received"
  | "payout_processed";

export interface NotificationPayload {
  event: NotificationEvent;
  bookingId: string;
  cosplayerEmail?: string | null;
  cosplayerName?: string | null;
  kamekoEmail?: string | null;
  kamekoName?: string | null;
  adminEmail?: string | null;
  packageName?: string | null;
  slotDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  totalAmount?: number | null;
  paymentRef?: string | null;
  progressNote?: string | null;
  galleryUrl?: string | null;
  reviewRating?: number | null;
  reviewComment?: string | null;
  reviewReply?: string | null;
  payoutAmount?: number | null;
  payoutRef?: string | null;
}

/** Ambil email admin pertama dari profiles (role=admin) + auth.users. */
async function getAdminEmail(): Promise<string | null> {
  try {
    const admin = createAdminClient();
    const { data: profiles } = await admin
      .from("profiles")
      .select("id")
      .eq("role", "admin")
      .limit(1);
    if (!profiles || profiles.length === 0) return null;
    const adminId = profiles[0].id;
    const { data: authUser } = await admin.auth.admin.getUserById(adminId);
    return authUser.user?.email ?? null;
  } catch {
    return null;
  }
}

function getEdgeFunctionUrl(): string {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  if (!supabaseUrl) return "";
  return `${supabaseUrl}/functions/v1/send-notification`;
}

function getAppUrl(): string {
  const url = (
    process.env.APP_URL ??
    process.env.NEXT_PUBLIC_APP_URL ??
    process.env.NEXT_PUBLIC_SITE_URL ??
    "http://localhost:3000"
  ) as string;
  return url.replace(/\/$/, "");
}

/**
 * URL halaman galeri terproteksi di aplikasi (BUKAN host Supabase).
 * Internal: file ini diimpor dari Server Action, jadi tidak boleh
 * mengekspor fungsi non-async.
 */
function buildGalleryDeliveryUrl(bookingId: string): string {
  return `${getAppUrl()}/dashboard/cosplayer/galeri/${bookingId}`;
}

async function getBookingDetails(bookingId: string): Promise<{
  cosplayerEmail: string | null;
  cosplayerName: string | null;
  kamekoEmail: string | null;
  kamekoName: string | null;
  packageName: string | null;
  slotDate: string | null;
  startTime: string | null;
  endTime: string | null;
  totalAmount: number | null;
  progressNote: string | null;
} | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("bookings")
    .select(
      `
      id,
      cosplayer_id,
      kameko_id,
      slot_date,
      start_time,
      end_time,
      total_amount,
      progress_note,
      cosplayer:profiles!bookings_cosplayer_id_fkey(full_name),
      kameko:profiles!bookings_kameko_id_fkey(full_name),
      package:packages(name)
    `
    )
    .eq("id", bookingId)
    .maybeSingle();

  if (error || !data) return null;

  const booking = data as unknown as {
    cosplayer_id: string;
    kameko_id: string;
    slot_date: string;
    start_time: string | null;
    end_time: string | null;
    total_amount: number;
    progress_note: string | null;
    cosplayer: { full_name: string | null } | null;
    kameko: { full_name: string | null } | null;
    package: { name: string } | null;
  };

  // profiles tidak punya kolom email — ambil dari auth.users via admin API.
  const [cosplayerUser, kamekoUser] = await Promise.all([
    admin.auth.admin.getUserById(booking.cosplayer_id),
    admin.auth.admin.getUserById(booking.kameko_id),
  ]);

  return {
    cosplayerEmail: cosplayerUser.data.user?.email ?? null,
    cosplayerName: booking.cosplayer?.full_name ?? null,
    kamekoEmail: kamekoUser.data.user?.email ?? null,
    kamekoName: booking.kameko?.full_name ?? null,
    packageName: booking.package?.name ?? null,
    slotDate: booking.slot_date,
    startTime: booking.start_time?.slice(0, 5) ?? null,
    endTime: booking.end_time?.slice(0, 5) ?? null,
    totalAmount: booking.total_amount,
    progressNote: booking.progress_note,
  };
}

/**
 * Kirim notifikasi email via Supabase Edge Function.
 * Fungsi ini non-blocking (fire-and-forget) untuk tidak memperlambat server actions.
 */
export async function sendNotification(payload: NotificationPayload): Promise<void> {
  const url = getEdgeFunctionUrl();
  if (!url) {
    console.warn("[Notification] Edge Function URL not configured (NEXT_PUBLIC_SUPABASE_URL missing)");
    return;
  }

  // Fire and forget - don't await to avoid blocking the main flow
  fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY ?? ""}`,
    },
    body: JSON.stringify(payload),
  }).catch((err) => {
    console.error("[Notification] Failed to send notification:", err);
  });
}

/**
 * Kirim notifikasi booking_created - butuh detail booking dari DB
 */
export async function notifyBookingCreated(bookingId: string): Promise<void> {
  const details = await getBookingDetails(bookingId);
  if (!details) return;

  await sendNotification({
    event: "booking_created",
    bookingId,
    cosplayerEmail: details.cosplayerEmail,
    cosplayerName: details.cosplayerName,
    kamekoEmail: details.kamekoEmail,
    kamekoName: details.kamekoName,
    packageName: details.packageName,
    slotDate: details.slotDate,
    startTime: details.startTime,
    endTime: details.endTime,
    totalAmount: details.totalAmount,
  });
}

/**
 * Kirim notifikasi booking_confirmed / booking_rejected
 */
export async function notifyBookingStatusChanged(
  bookingId: string,
  event: "booking_confirmed" | "booking_rejected"
): Promise<void> {
  const details = await getBookingDetails(bookingId);
  if (!details) return;

  const adminEmail = await getAdminEmail();

  await sendNotification({
    event,
    bookingId,
    cosplayerEmail: details.cosplayerEmail,
    cosplayerName: details.cosplayerName,
    kamekoEmail: details.kamekoEmail,
    kamekoName: details.kamekoName,
    adminEmail,
    packageName: details.packageName,
    slotDate: details.slotDate,
    startTime: details.startTime,
    endTime: details.endTime,
    totalAmount: details.totalAmount,
  });
}

/**
 * Kirim notifikasi payment_received - dikirim ke keduanya
 */
export async function notifyPaymentReceived(bookingId: string, paymentRef?: string): Promise<void> {
  const details = await getBookingDetails(bookingId);
  if (!details) return;

  const adminEmail = await getAdminEmail();

  await sendNotification({
    event: "payment_received",
    bookingId,
    cosplayerEmail: details.cosplayerEmail,
    cosplayerName: details.cosplayerName,
    kamekoEmail: details.kamekoEmail,
    kamekoName: details.kamekoName,
    adminEmail,
    packageName: details.packageName,
    slotDate: details.slotDate,
    startTime: details.startTime,
    endTime: details.endTime,
    totalAmount: details.totalAmount,
    paymentRef: paymentRef ?? null,
  });
}

/**
 * Kirim notifikasi session_started - dikirim ke keduanya
 */
export async function notifySessionStarted(bookingId: string): Promise<void> {
  const details = await getBookingDetails(bookingId);
  if (!details) return;

  await sendNotification({
    event: "session_started",
    bookingId,
    cosplayerEmail: details.cosplayerEmail,
    cosplayerName: details.cosplayerName,
    kamekoEmail: details.kamekoEmail,
    kamekoName: details.kamekoName,
    packageName: details.packageName,
    slotDate: details.slotDate,
    startTime: details.startTime,
    endTime: details.endTime,
    totalAmount: details.totalAmount,
    progressNote: details.progressNote,
  });
}

/**
 * Kirim notifikasi gallery_ready - hanya ke cosplayer
 * galleryUrl harus berupa URL halaman dashboard galeri terproteksi (bukan raw file URL).
 */
export async function notifyGalleryReady(bookingId: string, galleryUrl?: string): Promise<void> {
  const details = await getBookingDetails(bookingId);
  if (!details) return;

  // Link WAJIB ke halaman galeri di domain aplikasi (APP_URL chain), bukan host Supabase.
  // URL apa pun yang berasal dari host benar dipertahankan; selain itu dibangun ulang.
  const appUrl = getAppUrl();
  const protectedGalleryUrl =
    galleryUrl && galleryUrl.startsWith(`${appUrl}/`)
      ? galleryUrl
      : buildGalleryDeliveryUrl(bookingId);

  await sendNotification({
    event: "gallery_ready",
    bookingId,
    cosplayerEmail: details.cosplayerEmail,
    cosplayerName: details.cosplayerName,
    packageName: details.packageName,
    slotDate: details.slotDate,
    totalAmount: details.totalAmount,
    galleryUrl: protectedGalleryUrl,
  });
}

/**
 * Kirim notifikasi review_received - hanya ke kameko
 */
export async function notifyReviewReceived(
  bookingId: string,
  _rating: number,
  _comment: string | null,
  _reply: string | null
): Promise<void> {
  const details = await getBookingDetails(bookingId);
  if (!details) return;

  // Argumen pemanggil sengaja tidak dipakai (lihat catatan di bawah).
  void _rating;
  void _comment;
  void _reply;

  // Isi ulasan SELALU dibaca dari DB; argumen pemanggil diabaikan supaya
  // klien tidak bisa menyuntikkan rating/komentar/balasan ke email.
  const admin = createAdminClient();
  const { data: review } = await admin
    .from("reviews")
    .select("rating, comment, reply")
    .eq("booking_id", bookingId)
    .maybeSingle();

  await sendNotification({
    event: "review_received",
    bookingId,
    kamekoEmail: details.kamekoEmail,
    kamekoName: details.kamekoName,
    cosplayerName: details.cosplayerName,
    packageName: details.packageName,
    slotDate: details.slotDate,
    reviewRating: review?.rating ?? null,
    reviewComment: review?.comment ?? null,
    reviewReply: review?.reply ?? null,
  });
}

/**
 * Kirim notifikasi payout_processed - hanya ke kameko
 */
export async function notifyPayoutProcessed(
  bookingId: string,
  payoutAmount: number,
  payoutRef?: string
): Promise<void> {
  const details = await getBookingDetails(bookingId);
  if (!details) return;

  await sendNotification({
    event: "payout_processed",
    bookingId,
    kamekoEmail: details.kamekoEmail,
    kamekoName: details.kamekoName,
    packageName: details.packageName,
    slotDate: details.slotDate,
    payoutAmount,
    payoutRef: payoutRef ?? null,
  });
}