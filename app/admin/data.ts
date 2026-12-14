import "server-only";

import type { User } from "@supabase/supabase-js";

import { requireAdmin, type AuthedProfile } from "@/lib/auth/guards";
import type { UserRole } from "@/lib/auth/roles";
import { createAdminClient } from "@/lib/supabase/admin";

export type AdminPackage = {
  id: string;
  slug: string;
  name: string;
  price: number | null;
  duration_label: string;
  photo_count: number | null;
  edited_count: number | null;
  revisions: number | null;
  description: string;
  features: string[];
  is_active: boolean;
  sort_order: number;
  created_at: string;
};

export type AdminKameko = {
  id: string;
  full_name: string;
  handle: string;
  city: string | null;
  is_verified: boolean;
  rating_avg: number;
  rating_count: number;
  promoted_until: string | null;
  promoted_scope: string;
  bank_name: string | null;
  bank_account_number: string | null;
  bank_account_name: string | null;
  available_balance: number;
  completed_sessions: number;
};

export type AdminBooking = {
  id: string;
  cosplayer_id: string;
  kameko_id: string;
  package_id: string;
  availability_id: string | null;
  slot_date: string;
  start_time: string | null;
  end_time: string | null;
  total_amount: number;
  service_fee: number;
  status: "menunggu_konfirmasi" | "dikonfirmasi" | "selesai" | "batal" | "sengketa";
  progress_note: string | null;
  created_at: string;
  cosplayer_name: string;
  kameko_name: string;
  package_name: string;
  payment_status: "menunggu" | "dibayar" | "dikembalikan";
  /** URL bertanda tangan (1 jam) untuk bukti transfer, null bila belum unggah. */
  payment_proof_url: string | null;
};

export type AdminUser = {
  id: string;
  role: UserRole;
  full_name: string;
  handle: string;
  city: string | null;
  created_at: string;
  email: string | null;
  banned_until: string | null;
  is_banned: boolean;
};

export type AdminStats = {
  totalUsers: number;
  totalBookings: number;
  paidRevenue: number;
  pendingPayout: number;
};

type ProfileRecord = {
  id: string;
  role: UserRole;
  full_name: string;
  handle: string;
  city: string | null;
  created_at: string;
};

type BookingRecord = Omit<
  AdminBooking,
  "cosplayer_name" | "kameko_name" | "package_name" | "payment_status" | "payment_proof_url"
> & { payment_proof_path?: string | null };

type PaymentRecord = {
  id: string;
  booking_id: string;
  amount: number;
  payment_type: "full" | "refund";
  status: "menunggu" | "dibayar" | "dikembalikan";
  gateway: string | null;
  gateway_ref: string | null;
  created_at: string;
};

/** Satu baris riwayat transaksi pembayaran booking untuk dashboard admin. */
export type AdminBookingTransaction = {
  id: string;
  booking_id: string;
  cosplayer_name: string;
  kameko_name: string;
  package_name: string;
  payment_type: "full" | "refund";
  amount: number;
  status: "menunggu" | "dibayar" | "dikembalikan";
  gateway: string | null;
  gateway_ref: string | null;
  created_at: string;
};

export type PromotionPlan = {
  id: string;
  name: string;
  description: string | null;
  duration_days: number;
  price_cents: number;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

/** Satu klaim pembayaran promosi (kameko/cosplayer) yang menunggu verifikasi admin. */
export type PromotionPaymentClaim = {
  id: number;
  ownerType: "kameko" | "cosplayer";
  ownerId: string;
  ownerName: string;
  planName: string;
  durationDays: number;
  priceCents: number;
  paymentRef: string | null;
  createdAt: string;
};

export type AdminDashboardData = {
  profile: AuthedProfile;
  stats: AdminStats;
  packages: AdminPackage[];
  kamekos: AdminKameko[];
  bookings: AdminBooking[];
  bookingTransactions: AdminBookingTransaction[];
  users: AdminUser[];
  kamekoPromotionPlans: PromotionPlan[];
  cosplayerPromotionPlans: PromotionPlan[];
  promotionClaims: PromotionPaymentClaim[];
};

function throwQueryError(label: string, error: { message: string } | null) {
  if (error) throw new Error(`${label}: ${error.message}`);
}

function authUserIsBanned(user: User | undefined) {
  if (!user?.banned_until) return false;
  const timestamp = new Date(user.banned_until).getTime();
  return Number.isFinite(timestamp) && timestamp > Date.now();
}

function paymentStatusFor(bookingId: string, payments: PaymentRecord[]) {
  const rows = payments.filter((payment) => payment.booking_id === bookingId);
  if (rows.some((payment) => payment.payment_type === "refund" && payment.status === "dikembalikan")) {
    return "dikembalikan" as const;
  }
  if (rows.some((payment) => payment.payment_type === "full" && payment.status === "dibayar")) {
    return "dibayar" as const;
  }
  return "menunggu" as const;
}

export async function getAdminDashboardData(): Promise<AdminDashboardData> {
  const profile = await requireAdmin();
  const admin = createAdminClient();

  const [
    packagesResult,
    kamekoPromotionPlansResult,
    cosplayerPromotionPlansResult,
    kamekoClaimsResult,
    cosplayerClaimsResult,
    kamekosResult,
    bookingsResult,
    profilesResult,
    authUsersResult,
    userCountResult,
    bookingCountResult,
    revenueResult,
    payoutResult,
  ] = await Promise.all([
    admin.from("packages").select("*").order("sort_order").order("created_at").limit(200),
    admin.from("promotion_plans").select("*").order("sort_order"),
    admin.from("cosplayer_promotion_plans").select("*").order("sort_order"),
    // Klaim pembayaran promosi yang menunggu verifikasi admin: status pending
    // tetapi sudah punya payment_ref (pembeli menekan "saya sudah bayar").
    admin
      .from("promotion_purchases")
      .select("id, kameko_id, plan_id, duration_days, price_cents, payment_ref, created_at")
      .eq("status", "pending")
      .not("payment_ref", "is", null)
      .order("created_at", { ascending: true })
      .limit(200),
    admin
      .from("cosplayer_promotion_purchases")
      .select("id, cosplayer_id, plan_id, duration_days, price_cents, payment_ref, created_at")
      .eq("status", "pending")
      .not("payment_ref", "is", null)
      .order("created_at", { ascending: true })
      .limit(200),
    admin
      .from("profiles")
      .select(
        "id, full_name, handle, city, is_verified, rating_avg, rating_count, promoted_until, promoted_scope, bank_name, bank_account_number, bank_account_name"
      )
      .eq("role", "kameko")
      .order("created_at", { ascending: false })
      .limit(200),
    admin
      .from("bookings")
      .select(
        "id, cosplayer_id, kameko_id, package_id, availability_id, slot_date, start_time, end_time, total_amount, service_fee, status, progress_note, created_at, payment_proof_path"
      )
      .order("created_at", { ascending: false })
      .limit(200),
    admin
      .from("profiles")
      .select("id, role, full_name, handle, city, created_at")
      .order("created_at", { ascending: false })
      .limit(1000),
    admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    admin.from("profiles").select("id", { count: "exact", head: true }),
    admin.from("bookings").select("id", { count: "exact", head: true }),
    admin
      .from("payments")
      .select("amount")
      .eq("payment_type", "full")
      .eq("status", "dibayar"),
    admin
      .from("wallet_transactions")
      .select("amount")
      .eq("txn_type", "debit")
      .in("status", ["pending", "menunggu", "diproses"]),
  ]);

  throwQueryError("Gagal memuat paket", packagesResult.error);
  throwQueryError("Gagal memuat kameko", kamekosResult.error);
  throwQueryError("Gagal memuat booking", bookingsResult.error);
  throwQueryError("Gagal memuat rencana promosi kameko", kamekoPromotionPlansResult.error);
  throwQueryError("Gagal memuat rencana promosi cosplayer", cosplayerPromotionPlansResult.error);
  throwQueryError("Gagal memuat klaim promosi kameko", kamekoClaimsResult.error);
  throwQueryError("Gagal memuat klaim promosi cosplayer", cosplayerClaimsResult.error);
  throwQueryError("Gagal memuat pengguna", profilesResult.error);
  throwQueryError("Gagal memuat akun Auth", authUsersResult.error);
  throwQueryError("Gagal menghitung pengguna", userCountResult.error);
  throwQueryError("Gagal menghitung booking", bookingCountResult.error);
  throwQueryError("Gagal menghitung revenue", revenueResult.error);
  throwQueryError("Gagal menghitung payout", payoutResult.error);

  const packages = (packagesResult.data ?? []) as AdminPackage[];
  const kamekoPromotionPlans = (kamekoPromotionPlansResult.data ?? []) as PromotionPlan[];
  const cosplayerPromotionPlans = (cosplayerPromotionPlansResult.data ?? []) as PromotionPlan[];
  const kamekoRows = (kamekosResult.data ?? []) as Array<
    Omit<AdminKameko, "available_balance" | "completed_sessions">
  >;
  const kamekoIds = kamekoRows.map((k) => k.id);

  const [walletRowsResult, completedBookingsResult] = kamekoIds.length
    ? await Promise.all([
        admin
          .from("wallet_transactions")
          .select("kameko_id, amount, txn_type, status")
          .in("kameko_id", kamekoIds),
        admin
          .from("bookings")
          .select("kameko_id")
          .in("kameko_id", kamekoIds)
          .eq("status", "selesai"),
      ])
    : [{ data: [], error: null }, { data: [], error: null }];

  throwQueryError("Gagal memuat saldo kameko", walletRowsResult.error);
  throwQueryError("Gagal memuat sesi selesai kameko", completedBookingsResult.error);

  const availableByKameko = new Map<string, number>();
  for (const row of (walletRowsResult.data ?? []) as Array<{
    kameko_id: string;
    amount: number;
    txn_type: "kredit" | "debit";
    status: string;
  }>) {
    const current = availableByKameko.get(row.kameko_id) ?? 0;
    const amount = Number(row.amount) || 0;
    if (row.status === "selesai" && row.txn_type === "kredit") {
      availableByKameko.set(row.kameko_id, current + amount);
    } else if (row.status === "selesai" && row.txn_type === "debit") {
      availableByKameko.set(row.kameko_id, current - amount);
    }
  }

  const completedByKameko = new Map<string, number>();
  for (const row of (completedBookingsResult.data ?? []) as Array<{ kameko_id: string }>) {
    completedByKameko.set(row.kameko_id, (completedByKameko.get(row.kameko_id) ?? 0) + 1);
  }

  const kamekos: AdminKameko[] = kamekoRows.map((row) => ({
    ...row,
    available_balance: availableByKameko.get(row.id) ?? 0,
    completed_sessions: completedByKameko.get(row.id) ?? 0,
  }));
  const bookingRows = (bookingsResult.data ?? []) as unknown as BookingRecord[];
  const profiles = (profilesResult.data ?? []) as ProfileRecord[];
  const authUsers = new Map((authUsersResult.data?.users ?? []).map((user) => [user.id, user]));

  const bookingIds = bookingRows.map((booking) => booking.id);
  let bookingPayments: PaymentRecord[] = [];
  if (bookingIds.length > 0) {
    const paymentsResult = await admin
      .from("payments")
      .select("id, booking_id, amount, payment_type, status, gateway, gateway_ref, created_at")
      .in("booking_id", bookingIds)
      .order("created_at", { ascending: false });
    throwQueryError("Gagal memuat pembayaran booking", paymentsResult.error);
    bookingPayments = (paymentsResult.data ?? []) as PaymentRecord[];
  }

  // Bukti transfer ada di bucket privat: admin butuh signed URL, bukan URL publik.
  const proofPaths = bookingRows
    .map((booking) => (booking as { payment_proof_path?: string | null }).payment_proof_path)
    .filter((path): path is string => Boolean(path));
  const proofUrls = new Map<string, string>();
  if (proofPaths.length > 0) {
    const { data: signed } = await admin.storage
      .from("payment-proofs")
      .createSignedUrls(proofPaths, 60 * 60);
    for (const item of signed ?? []) {
      if (item.path && item.signedUrl && !item.error) proofUrls.set(item.path, item.signedUrl);
    }
  }

  const profilesById = new Map(profiles.map((item) => [item.id, item]));
  const kamekosById = new Map(kamekos.map((item) => [item.id, item]));
  const packagesById = new Map(packages.map((item) => [item.id, item]));

  const bookings = bookingRows.map((booking) => ({
    ...booking,
    cosplayer_name: profilesById.get(booking.cosplayer_id)?.full_name ?? "Profil tidak tersedia",
    kameko_name:
      profilesById.get(booking.kameko_id)?.full_name ??
      kamekosById.get(booking.kameko_id)?.full_name ??
      "Profil tidak tersedia",
    package_name: packagesById.get(booking.package_id)?.name ?? "Paket tidak tersedia",
    payment_status: paymentStatusFor(booking.id, bookingPayments),
    payment_proof_url:
      proofUrls.get((booking as { payment_proof_path?: string | null }).payment_proof_path ?? "") ??
      null,
  }));

  const bookingTransactions: AdminBookingTransaction[] = bookingPayments.map((payment) => {
    const booking = bookings.find((item) => item.id === payment.booking_id);
    return {
      id: payment.id,
      booking_id: payment.booking_id,
      cosplayer_name: booking?.cosplayer_name ?? "Profil tidak tersedia",
      kameko_name: booking?.kameko_name ?? "Profil tidak tersedia",
      package_name: booking?.package_name ?? "Paket tidak tersedia",
      payment_type: payment.payment_type,
      amount: Number(payment.amount),
      status: payment.status,
      gateway: payment.gateway,
      gateway_ref: payment.gateway_ref,
      created_at: payment.created_at,
    };
  });

  const users = profiles.map((item) => {
    const authUser = authUsers.get(item.id);
    return {
      ...item,
      email: authUser?.email ?? null,
      banned_until: authUser?.banned_until ?? null,
      is_banned: authUserIsBanned(authUser),
    };
  });

  const kamekoPlansById = new Map(kamekoPromotionPlans.map((plan) => [plan.id, plan]));
  const cosplayerPlansById = new Map(cosplayerPromotionPlans.map((plan) => [plan.id, plan]));

  const kamekoClaimRows = (kamekoClaimsResult.data ?? []) as Array<{
    id: number;
    kameko_id: string;
    plan_id: string;
    duration_days: number;
    price_cents: number;
    payment_ref: string | null;
    created_at: string;
  }>;
  const cosplayerClaimRows = (cosplayerClaimsResult.data ?? []) as Array<{
    id: number;
    cosplayer_id: string;
    plan_id: string;
    duration_days: number;
    price_cents: number;
    payment_ref: string | null;
    created_at: string;
  }>;

  // Gabungkan klaim kameko + cosplayer jadi satu daftar verifikasi.
  const promotionClaims: PromotionPaymentClaim[] = [
    ...kamekoClaimRows.map((row) => ({
      id: row.id,
      ownerType: "kameko" as const,
      ownerId: row.kameko_id,
      ownerName: profilesById.get(row.kameko_id)?.full_name ?? "Tidak diketahui",
      planName: kamekoPlansById.get(row.plan_id)?.name ?? row.plan_id,
      durationDays: row.duration_days,
      priceCents: row.price_cents,
      paymentRef: row.payment_ref,
      createdAt: row.created_at,
    })),
    ...cosplayerClaimRows.map((row) => ({
      id: row.id,
      ownerType: "cosplayer" as const,
      ownerId: row.cosplayer_id,
      ownerName: profilesById.get(row.cosplayer_id)?.full_name ?? "Tidak diketahui",
      planName: cosplayerPlansById.get(row.plan_id)?.name ?? row.plan_id,
      durationDays: row.duration_days,
      priceCents: row.price_cents,
      paymentRef: row.payment_ref,
      createdAt: row.created_at,
    })),
  ].sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const paidRevenue = (revenueResult.data ?? []).reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
  const pendingPayout = (payoutResult.data ?? []).reduce((sum, row) => sum + (Number(row.amount) || 0), 0);

  return {
    profile,
    stats: {
      totalUsers: userCountResult.count ?? 0,
      totalBookings: bookingCountResult.count ?? 0,
      paidRevenue,
      pendingPayout,
    },
    packages,
    kamekos,
    kamekoPromotionPlans,
    cosplayerPromotionPlans,
    promotionClaims,
    bookings,
    bookingTransactions,
    users,
  };
}
