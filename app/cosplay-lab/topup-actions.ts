"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAdmin, requireAuth } from "@/lib/auth/guards";
import { creditVerifiedTopup } from "@/lib/payment/topup-credit";
import { createAdminClient } from "@/lib/supabase/admin";

export type CreditPackage = {
  id: string;
  name: string;
  description: string | null;
  price_rupiah: number;
  credit_amount: number;
  bonus_credit: number;
  sort_order: number;
  is_active: boolean;
  metadata: Record<string, unknown> | null;
};

export type CreditTopup = {
  id: string;
  user_id: string;
  package_id: string | null;
  amount_rupiah: number;
  credit_amount: number;
  reference: string;
  status: "pending" | "paid" | "cancelled" | "expired";
  created_at: string;
  expires_at: string | null;
  paid_at: string | null;
  claimed_at: string | null;
};

const TOPUP_COLUMNS =
  "id, user_id, package_id, amount_rupiah, credit_amount, reference, status, created_at, expires_at, paid_at, claimed_at";

function makeTopupReference(userId: string) {
  const short = userId.replace(/-/g, "").slice(0, 8).toUpperCase();
  const ts = Date.now().toString(36).toUpperCase().slice(-5);
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `TOPUP-${short}-${ts}${rand}`;
}

export async function getActiveCreditPackages(): Promise<CreditPackage[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("credit_packages")
    .select("id, name, description, price_rupiah, credit_amount, bonus_credit, sort_order, is_active, metadata")
    .eq("is_active", true)
    .order("sort_order", { ascending: true });

  if (error) {
    console.error("getActiveCreditPackages error:", error);
    return [];
  }
  return (data ?? []) as CreditPackage[];
}

/**
 * Buat pesanan topup. Harga dan jumlah kredit SELALU dibaca dari tabel
 * credit_packages di server — tidak ada nominal yang datang dari browser.
 * Baris dibuat dengan status 'pending'; kredit baru masuk setelah pembayaran
 * diverifikasi (admin atau webhook gateway).
 */
export async function createCreditTopup(packageId: string): Promise<{ topupId: string }> {
  const user = await requireAuth();
  const admin = createAdminClient();

  const { data: pkg, error: pkgError } = await admin
    .from("credit_packages")
    .select("id, name, price_rupiah, credit_amount, bonus_credit, is_active")
    .eq("id", packageId)
    .eq("is_active", true)
    .maybeSingle();

  if (pkgError) throw pkgError;
  if (!pkg) throw new Error("Paket topup tidak ditemukan.");

  const reference = makeTopupReference(user.id);
  const totalCredit = (pkg.credit_amount ?? 0) + (pkg.bonus_credit ?? 0);
  if (totalCredit <= 0) throw new Error("Paket topup tidak valid.");

  const { data: topup, error: insertError } = await admin
    .from("credit_topups")
    .insert({
      user_id: user.id,
      package_id: pkg.id,
      amount_rupiah: pkg.price_rupiah,
      credit_amount: totalCredit,
      reference,
      status: "pending",
    })
    .select("id")
    .single();

  if (insertError) throw insertError;

  revalidatePath("/cosplay-lab/topup");
  return { topupId: topup.id };
}

export async function getCreditTopup(topupId: string): Promise<CreditTopup | null> {
  const user = await requireAuth();
  const admin = createAdminClient();

  const { data, error } = await admin
    .from("credit_topups")
    .select(TOPUP_COLUMNS)
    .eq("id", topupId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;
  // Admin boleh melihat topup siapa pun untuk memverifikasi pembayaran.
  if (data.user_id !== user.id && user.role !== "admin") throw new Error("Akses ditolak.");
  return data as CreditTopup;
}

export async function getPendingTopups(): Promise<CreditTopup[]> {
  const user = await requireAuth();
  const admin = createAdminClient();

  const { data, error } = await admin
    .from("credit_topups")
    .select(TOPUP_COLUMNS)
    .eq("user_id", user.id)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(10);

  if (error) {
    console.error("getPendingTopups error:", error);
    return [];
  }
  return (data ?? []) as CreditTopup[];
}

/**
 * Pemilik MENGKLAIM sudah transfer. Status tetap 'pending' dan kredit TIDAK
 * ditambahkan di sini — hanya admin/gateway tervalidasi yang boleh menandai
 * lunas. Idempoten: klaim kedua tidak mengubah apa pun.
 */
export async function claimCreditTopup(formData: FormData): Promise<void> {
  const user = await requireAuth();
  const topupId = String(formData.get("topupId") ?? "");
  if (!topupId) throw new Error("ID topup diperlukan.");

  const admin = createAdminClient();

  const { data: topup, error: topupError } = await admin
    .from("credit_topups")
    .select("id, user_id, status, claimed_at, created_at, expires_at")
    .eq("id", topupId)
    .maybeSingle();

  if (topupError) throw topupError;
  if (!topup) throw new Error("Topup tidak ditemukan.");
  if (topup.user_id !== user.id) throw new Error("Akses ditolak.");
  if (topup.status === "cancelled") throw new Error("Topup ini sudah dibatalkan.");
  if (topup.status === "expired") throw new Error("Topup ini sudah kedaluwarsa.");

  if (topup.status === "pending" && !topup.claimed_at) {
    const { error } = await admin
      .from("credit_topups")
      .update({ claimed_at: new Date().toISOString() })
      .eq("id", topupId)
      .eq("status", "pending")
      .is("claimed_at", null);
    if (error) throw error;
  }

  revalidatePath("/cosplay-lab/topup");
  revalidatePath(`/cosplay-lab/topup/${topupId}`);
  redirect(`/cosplay-lab/topup/${topupId}?claim=1`);
}

/**
 * Admin memverifikasi transfer topup lalu menambahkan kredit.
 * Satu-satunya jalur manual yang boleh menandai topup lunas.
 */
export async function adminApproveCreditTopup(formData: FormData): Promise<void> {
  await requireAdmin();
  const topupId = String(formData.get("topupId") ?? "");
  if (!topupId) throw new Error("ID topup diperlukan.");

  await creditVerifiedTopup(topupId);
  revalidatePath("/admin");
}
