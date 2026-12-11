"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";

import { requireAuth } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { type CosplayStyle } from "@/lib/cosplay-gen/types";
import {
  assertProviderReady,
  debitCredit,
  parseVariantCount,
  processGenerationJob,
  totalCreditCost,
} from "@/lib/cosplay-gen/job-helpers";

export type CosplayLabActionState = {
  ok: boolean;
  message?: string;
  jobId?: string;
};

/**
 * Ambil saldo kredit user saat ini.
 */
export async function getUserCreditBalance(): Promise<{ balance: number }> {
  const user = await requireAuth();
  const admin = createAdminClient();

  const { data, error } = await admin.rpc("get_user_credit_balance", {
    p_user_id: user.id,
  });

  if (error) throw error;
  return { balance: data ?? 0 };
}

/**
 * Ambil daftar gaya cosplay yang aktif (untuk picker UI).
 */
export async function getActiveCosplayStyles(): Promise<CosplayStyle[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("cosplay_styles")
    .select("id, slug, name, description, credit_cost, preview_image_path, sort_order, prompt_template, negative_prompt, is_active")
    .eq("is_active", true)
    .order("sort_order", { ascending: true });

  if (error) throw error;
  
  // Map snake_case DB fields to camelCase TypeScript types
  return (data ?? []).map((style) => ({
    id: style.id,
    slug: style.slug,
    name: style.name,
    description: style.description,
    promptTemplate: style.prompt_template ?? "",
    negativePrompt: style.negative_prompt ?? null,
    previewImagePath: style.preview_image_path ?? null,
    creditCost: style.credit_cost ?? 3000,
    isActive: style.is_active ?? true,
    sortOrder: style.sort_order ?? 0,
  })) as CosplayStyle[];
}

/**
 * Buat job generasi baru:
 * 1. Validasi kredit user cukup
 * 2. Upload foto input ke bucket privat
 * 3. Insert job ke cosplay_generations (status=pending)
 * 4. Potong kredit (insert credit_ledger kind=generate)
 * 5. Trigger Edge Function (async) untuk proses generate
 */
export async function createCosplayGeneration(
  formData: FormData,
): Promise<void> {
  const user = await requireAuth();
  const admin = createAdminClient();
  assertProviderReady();

  const styleId = formData.get("styleId") as string;
  const file = formData.get("image") as File | null;
  const promptOverride = (formData.get("prompt") as string)?.trim() || null;
  const negativePrompt = (formData.get("negativePrompt") as string)?.trim() || null;
  const variants = parseVariantCount(formData.get("variants"), 1);
  const seed = formData.get("seed") ? parseInt(formData.get("seed") as string) : null;

  if (!styleId) throw new Error("Style wajib dipilih.");
  if (!file || file.size === 0) throw new Error("Foto wajib diunggah.");

  // Validasi file
  const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
  if (!allowedTypes.includes(file.type)) {
    throw new Error("Format foto harus JPEG, PNG, atau WebP.");
  }
  const maxBytes = 10 * 1024 * 1024; // 10 MB
  if (file.size > maxBytes) {
    throw new Error("Ukuran foto maksimal 10 MB.");
  }

  // 1. Cek style & kredit
  const { data: style, error: styleError } = await admin
    .from("cosplay_styles")
    .select("id, slug, name, description, prompt_template, credit_cost, negative_prompt, is_active, preview_image_path")
    .eq("id", styleId)
    .eq("is_active", true)
    .maybeSingle();

  if (styleError) throw styleError;
  if (!style) throw new Error("Style tidak ditemukan atau tidak aktif.");

  const creditCost = totalCreditCost(style.credit_cost, variants);
  if (creditCost <= 0) throw new Error("Biaya kredit gaya ini tidak valid. Hubungi admin.");

  // Cek saldo user (pre-check cepat; kepastian ada di debit atomik di bawah)
  const { data: balanceData, error: balError } = await admin.rpc("get_user_credit_balance", {
    p_user_id: user.id,
  });
  if (balError) throw balError;
  const balance = balanceData ?? 0;

  if (balance < creditCost) {
    throw new Error(`Kredit tidak cukup. Butuh ${creditCost.toLocaleString("id-ID")} kredit, tersisa ${balance.toLocaleString("id-ID")}.`);
  }

  // 2. Upload input image ke bucket privat
  const arrayBuffer = await file.arrayBuffer();
  const inputBytes = new Uint8Array(arrayBuffer);
  const ext = file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : "webp";
  const timestamp = Date.now();
  const inputPath = `${user.id}/${timestamp}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const { error: uploadError } = await admin.storage
    .from("cosplay-inputs")
    .upload(inputPath, inputBytes, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) {
    console.error("Upload input gagal:", uploadError);
    throw new Error("Gagal mengunggah foto. Coba lagi.");
  }

  // 3. Bangun prompt final
  const basePrompt = style.prompt_template.replace("{subject}", "a person");
  const finalPrompt = promptOverride ? `${basePrompt}, ${promptOverride}` : basePrompt;
  const finalNegative = negativePrompt ?? style.negative_prompt ?? null;

  // 2. Insert job (status=pending)
  const { data: job, error: jobError } = await admin
    .from("cosplay_generations")
    .insert({
      user_id: user.id,
      style_id: style.id,
      input_image_path: inputPath,
      input_mime_type: file.type,
      prompt: finalPrompt,
      negative_prompt: finalNegative,
      seed: seed ?? null,
      variants,
      credit_cost: creditCost,
      status: "pending",
    })
    .select("id")
    .single();

  if (jobError) {
    // Hapus file input kalau gagal insert job
    await admin.storage.from("cosplay-inputs").remove([inputPath]);
    throw jobError;
  }

  // 3. Potong kredit secara atomik (RPC dengan row lock per user).
  // Saldo tidak bisa negatif walau dua request berjalan bersamaan.
  try {
    await debitCredit({
      userId: user.id,
      amount: creditCost,
      reference: `generate:${job.id}`,
      generationId: job.id,
      description: `Generate ${style.name} x${variants}`,
    });
  } catch (debitError) {
    // Rollback: hapus job & file
    await admin.from("cosplay_generations").delete().eq("id", job.id);
    await admin.storage.from("cosplay-inputs").remove([inputPath]);
    throw debitError;
  }

  // 4. Jalankan worker. Edge Function dipakai bila terdeploy; kalau tidak
  // (404/500), proses langsung di server ini setelah respons terkirim.
  // Tanpa fallback ini job tertahan 'pending' selamanya padahal kredit sudah
  // terpotong — pengguna melihat "gagal generate" tapi saldo tetap berkurang.
  let triggered = false;
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/cosplay-generate`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ jobId: job.id }),
    });
    triggered = res.ok;
    if (!res.ok) console.error(`Trigger edge function gagal: HTTP ${res.status}`);
  } catch (e) {
    console.error("Trigger edge function gagal:", e);
  }

  if (!triggered) {
    after(async () => {
      try {
        await processGenerationJob(job.id);
      } catch (e) {
        console.error(`Proses job ${job.id} di server gagal:`, e);
      }
    });
  }

  revalidatePath("/cosplay-lab");
  revalidatePath("/cosplay-lab/history");

  // Redirect dengan pesan sukses
  redirect("/cosplay-lab?generated=1");
}

/**
 * Ambil riwayat generasi user (untuk halaman history).
 */
export async function getUserGenerations(): Promise<
  Array<{
    id: string;
    style_name: string;
    status: string;
    credit_cost: number;
    variants: number;
    created_at: string;
    completed_at: string | null;
    result_images: Array<{ path: string; mimeType: string }> | null;
    error_detail?: string | null;
    error_code?: string | null;
  }>
> {
  const user = await requireAuth();
  const admin = createAdminClient();

  const { data, error } = await admin
    .from("cosplay_generations")
    .select(
      `id,
      style_id,
      status,
      credit_cost,
      variants,
      created_at,
      completed_at,
      result_images,
      error_detail,
      error_code,
      cosplay_styles!inner(name)`
    )
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) throw error;

  return (data ?? []).map((g) => ({
    id: g.id,
    // style_id adalah FK tunggal; PostgREST mengembalikan objek tunggal (bukan array).
    style_name: (g.cosplay_styles as { name: string } | { name: string }[] | null)
      ? (Array.isArray(g.cosplay_styles)
          ? (g.cosplay_styles as { name: string }[])[0]?.name
          : (g.cosplay_styles as { name: string }).name)
      ?? "Unknown"
      : "Unknown",
    status: g.status,
    credit_cost: g.credit_cost,
    variants: g.variants,
    created_at: g.created_at,
    completed_at: g.completed_at,
    result_images: g.result_images as Array<{ path: string; mimeType: string }> | null,
    error_detail: g.error_detail,
    error_code: g.error_code,
  }));
}


/**
 * Klaim free trial satu kali per akun (5000 kredit).
 * Klaim dilakukan atomik di DB (RPC claim_free_trial): penanda
 * profiles.free_trial_used di-update bersyarat dan reference ledger stabil
 * `trial:<user_id>`, jadi dua request paralel tetap hanya menghasilkan satu
 * kredit.
 */
export async function claimFreeTrial(): Promise<{ ok: boolean; message: string; credits: number }> {
  const user = await requireAuth();
  const admin = createAdminClient();

  const credits = 5000;
  const { data: claimed, error } = await admin.rpc("claim_free_trial", {
    p_user_id: user.id,
    p_amount: credits,
  });

  if (error) {
    // RPC belum diterapkan: fallback ke jalur lama yang tetap idempoten
    // lewat reference unik per user.
    if (error.code === "42883" || error.code === "PGRST202") {
      const { data: profile, error: profileError } = await admin
        .from("profiles")
        .select("free_trial_used")
        .eq("id", user.id)
        .maybeSingle();
      if (profileError) throw profileError;
      if (!profile) throw new Error("Profil tidak ditemukan.");
      if (profile.free_trial_used) {
        return { ok: false, message: "Free trial sudah diklaim sebelumnya.", credits: 0 };
      }

      const { error: ledgerError } = await admin.from("credit_ledger").insert({
        user_id: user.id,
        kind: "topup",
        amount: credits,
        reference: `trial:${user.id}`,
        description: "Free trial sekali pakai (5000 kredit)",
      });
      // 23505 = reference sudah ada → sudah pernah diklaim.
      if (ledgerError && ledgerError.code !== "23505") throw ledgerError;

      const { error: updateError } = await admin
        .from("profiles")
        .update({ free_trial_used: true })
        .eq("id", user.id);
      if (updateError) throw updateError;

      revalidatePath("/cosplay-lab");
      return ledgerError
        ? { ok: false, message: "Free trial sudah diklaim sebelumnya.", credits: 0 }
        : { ok: true, message: "Free trial berhasil diklaim! 5000 kredit ditambahkan.", credits };
    }
    throw error;
  }

  revalidatePath("/cosplay-lab");

  if (!claimed) {
    return { ok: false, message: "Free trial sudah diklaim sebelumnya.", credits: 0 };
  }

  return { ok: true, message: "Free trial berhasil diklaim! 5000 kredit ditambahkan.", credits };
}

/**
 * Cek status free trial user (untuk UI).
 */
export async function getFreeTrialStatus(): Promise<{ claimed: boolean; canClaim: boolean }> {
  const user = await requireAuth();
  const admin = createAdminClient();

  const { data: profile, error } = await admin
    .from("profiles")
    .select("free_trial_used")
    .eq("id", user.id)
    .maybeSingle();

  if (error) throw error;
  if (!profile) return { claimed: true, canClaim: false };

  return { claimed: profile.free_trial_used ?? false, canClaim: !(profile.free_trial_used ?? false) };
}

/**
 * Hapus generasi milik user (hapus record + file output).
 */
export async function deleteUserGeneration(
  formData: FormData,
): Promise<void> {
  const user = await requireAuth();
  const admin = createAdminClient();

  const id = formData.get("generationId") as string;
  if (!id) throw new Error("ID generasi wajib diisi.");

  const { data: gen, error: genError } = await admin
    .from("cosplay_generations")
    .select("id, user_id, result_images")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (genError) throw genError;
  if (!gen) throw new Error("Generasi tidak ditemukan.");

  // Hapus file output dari storage
  if (gen.result_images) {
    const images = gen.result_images as Array<{ path: string }>;
    const paths = images.map((img) => img.path).filter(Boolean);
    if (paths.length > 0) {
      await admin.storage.from("cosplay-outputs").remove(paths);
    }
  }

  const { error: delError } = await admin
    .from("cosplay_generations")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (delError) throw delError;

  revalidatePath("/cosplay-lab/history");
}