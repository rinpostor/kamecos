import "server-only";

import { revalidatePath } from "next/cache";

import { createAdminClient } from "@/lib/supabase/admin";
import { isPaymentExpired, paymentExpiresAt } from "@/lib/payment/expiry";

/**
 * Tambahkan kredit topup ke ledger untuk topup yang SUDAH terverifikasi.
 *
 * PENTING: fungsi ini sengaja ditaruh di modul biasa (bukan file "use server")
 * supaya tidak menjadi server action yang bisa dipanggil langsung dari browser.
 * Pemanggil wajib sudah memvalidasi otoritas (requireAdmin atau webhook gateway
 * dengan signature valid).
 *
 * Idempoten lewat reference unik `topup:<reference>`.
 */
export async function creditVerifiedTopup(topupId: string): Promise<{ credited: boolean }> {
  const admin = createAdminClient();

  const { data: topup, error } = await admin
    .from("credit_topups")
    .select("id, user_id, amount_rupiah, credit_amount, reference, status, paid_at, created_at, expires_at")
    .eq("id", topupId)
    .maybeSingle();

  if (error) throw error;
  if (!topup) throw new Error("Topup tidak ditemukan.");

  if (topup.status === "paid") return { credited: false };
  if (topup.status === "cancelled") throw new Error("Topup ini sudah dibatalkan.");
  if (topup.status === "expired") throw new Error("Topup ini sudah kedaluwarsa.");
  if (topup.credit_amount <= 0) throw new Error("Jumlah kredit topup tidak valid.");

  // Jendela pembayaran ditegakkan di server: topup yang lewat batas waktu tidak
  // boleh dikreditkan, walau admin menekan tombol verifikasi.
  const expiresAt = topup.expires_at ?? paymentExpiresAt(topup.created_at);
  if (isPaymentExpired(expiresAt)) {
    await admin
      .from("credit_topups")
      .update({ status: "expired" })
      .eq("id", topupId)
      .eq("status", "pending");
    throw new Error("Topup sudah kedaluwarsa. Minta pengguna membuat topup baru.");
  }

  const { error: ledgerError } = await admin.from("credit_ledger").insert({
    user_id: topup.user_id,
    kind: "topup",
    amount: topup.credit_amount,
    reference: `topup:${topup.reference}`,
    description: `Topup kredit ${topup.credit_amount.toLocaleString("id-ID")} (Rp ${topup.amount_rupiah.toLocaleString("id-ID")})`,
  });

  // 23505 = reference sudah ada → kredit sudah pernah ditambahkan.
  if (ledgerError && ledgerError.code !== "23505") throw ledgerError;

  const { error: updateError } = await admin
    .from("credit_topups")
    .update({ status: "paid", paid_at: topup.paid_at ?? new Date().toISOString() })
    .eq("id", topupId)
    .eq("status", "pending");

  if (updateError) throw updateError;

  revalidatePath("/cosplay-lab");
  revalidatePath("/cosplay-lab/topup");
  revalidatePath(`/cosplay-lab/topup/${topupId}`);

  return { credited: !ledgerError };
}
