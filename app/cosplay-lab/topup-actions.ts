"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAuth } from "@/lib/auth/guards";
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
  status: "pending" | "paid" | "cancelled";
  created_at: string;
  paid_at: string | null;
};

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
    .select("id, user_id, package_id, amount_rupiah, credit_amount, reference, status, created_at, paid_at")
    .eq("id", topupId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;
  if (data.user_id !== user.id) throw new Error("Akses ditolak.");
  return data as CreditTopup;
}

export async function getPendingTopups(): Promise<CreditTopup[]> {
  const user = await requireAuth();
  const admin = createAdminClient();

  const { data, error } = await admin
    .from("credit_topups")
    .select("id, user_id, package_id, amount_rupiah, credit_amount, reference, status, created_at, paid_at")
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

export async function confirmCreditTopup(formData: FormData): Promise<void> {
  const user = await requireAuth();
  const topupId = String(formData.get("topupId") ?? "");
  if (!topupId) throw new Error("ID topup diperlukan.");

  const admin = createAdminClient();

  const { data: topup, error: topupError } = await admin
    .from("credit_topups")
    .select("id, user_id, amount_rupiah, credit_amount, reference, status")
    .eq("id", topupId)
    .maybeSingle();

  if (topupError) throw topupError;
  if (!topup) throw new Error("Topup tidak ditemukan.");
  if (topup.user_id !== user.id) throw new Error("Akses ditolak.");
  if (topup.status === "paid") {
    redirect(`/cosplay-lab/topup/${topupId}?paid=1`);
  }
  if (topup.status !== "pending") throw new Error("Topup tidak dapat dikonfirmasi.");

  // Idempotent: reference unik di credit_ledger mencegah double-credit
  const ledgerRef = `topup:${topup.reference}`;
  const { error: ledgerError } = await admin.from("credit_ledger").insert({
    user_id: topup.user_id,
    kind: "topup",
    amount: topup.credit_amount,
    reference: ledgerRef,
    description: `Topup kredit ${topup.credit_amount.toLocaleString("id-ID")} (Rp ${topup.amount_rupiah.toLocaleString("id-ID")})`,
  });

  if (ledgerError) {
    // Jika duplikat reference, anggap sudah diproses
    if (ledgerError.code === "23505") {
      await admin.from("credit_topups").update({ status: "paid", paid_at: new Date().toISOString() }).eq("id", topupId);
      redirect(`/cosplay-lab/topup/${topupId}?paid=1`);
    }
    throw ledgerError;
  }

  const { error: updateError } = await admin
    .from("credit_topups")
    .update({ status: "paid", paid_at: new Date().toISOString() })
    .eq("id", topupId)
    .eq("status", "pending");

  if (updateError) throw updateError;

  revalidatePath("/cosplay-lab");
  revalidatePath("/cosplay-lab/topup");
  revalidatePath(`/cosplay-lab/topup/${topupId}`);
  redirect(`/cosplay-lab/topup/${topupId}?paid=1`);
}
