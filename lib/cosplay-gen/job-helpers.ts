import { createAdminClient } from "@/lib/supabase/admin";
import {
  ALLOWED_IMAGE_MIMES,
  sniffImageMime,
  type AllowedImageMime as AllowedMime,
} from "@/lib/uploads/image-sniff";
import type { GenerationRequest, GenerationErrorCode } from "./types";
import { getActiveProvider } from "./registry";

/** Batas jumlah variasi per job. Dipakai route, server action, dan helper. */
export const VARIANTS_MIN = 1;
export const VARIANTS_MAX = 4;

/**
 * Validasi jumlah variasi dari input pengguna.
 * Nilai kosong memakai fallback; nilai di luar 1..4 (termasuk negatif) DITOLAK
 * agar biaya kredit tidak pernah negatif.
 */
export function parseVariantCount(value: unknown, fallback = 1): number {
  if (value === null || value === undefined) return fallback;
  const raw = typeof value === "number" ? String(value) : String(value).trim();
  if (!raw) return fallback;
  if (!/^\d+$/.test(raw)) {
    throw new Error(`Jumlah variasi harus bilangan bulat ${VARIANTS_MIN}–${VARIANTS_MAX}.`);
  }
  const n = Number(raw);
  if (n < VARIANTS_MIN || n > VARIANTS_MAX) {
    throw new Error(`Jumlah variasi harus bilangan bulat ${VARIANTS_MIN}–${VARIANTS_MAX}.`);
  }
  return n;
}

/** Batas ukuran foto input, sama dengan batas di UI. */
export const MAX_INPUT_IMAGE_BYTES = 10 * 1024 * 1024;

export type AllowedImageMime = AllowedMime;

export {
  ALLOWED_IMAGE_MIMES as ALLOWED_INPUT_IMAGE_MIMES,
  sniffImageMime,
};

/** Biaya total = biaya satuan (dari DB) x variasi; tidak pernah negatif. */
export function totalCreditCost(unitCost: number | null | undefined, variants: number): number {
  const unit = Math.max(0, Math.trunc(Number(unitCost ?? 0)));
  return unit * Math.max(VARIANTS_MIN, Math.min(VARIANTS_MAX, Math.trunc(variants)));
}

/**
 * Pastikan provider generate siap SEBELUM kredit dipotong. Tanpa ini, job
 * tetap dibuat lalu gagal tanpa refund saat konfigurasi provider salah —
 * saldo pengguna berkurang tanpa hasil.
 */
export function assertProviderReady(): void {
  try {
    getActiveProvider();
  } catch (error) {
    console.error("[cosplay-gen] Provider belum siap:", error);
    throw new Error(
      "Layanan generate sedang tidak tersedia. Kredit Anda tidak dipotong. " +
        "Coba lagi nanti atau hubungi admin (konfigurasi COSPLAY_PROVIDER/OPENAI_API_KEY di server belum lengkap)."
    );
  }
}

/** Ambil pesan ramah dari error RPC debit kredit atomik. */
function creditErrorMessage(error: { message?: string }): string | null {
  const msg = error.message ?? "";
  const m = /KREDIT_TIDAK_CUKUP\|(\d+)\|(\d+)/.exec(msg);
  if (!m) return null;
  const need = Number(m[1]).toLocaleString("id-ID");
  const balance = Number(m[2]).toLocaleString("id-ID");
  return `Kredit tidak cukup. Butuh ${need} kredit, tersisa ${balance}.`;
}

/**
 * Debit kredit lewat RPC atomik (row lock per user). Saldo tidak bisa negatif.
 * Fallback ke jalur lama (cek saldo + insert) hanya bila RPC belum diterapkan.
 */
export async function debitCredit(params: {
  userId: string;
  amount: number;
  reference: string;
  generationId: string;
  description: string;
}): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin.rpc("debit_credit_for_generation", {
    p_user_id: params.userId,
    p_amount: params.amount,
    p_reference: params.reference,
    p_generation_id: params.generationId,
    p_description: params.description,
  });

  if (!error) return;

  // RPC belum ada (migrasi belum diterapkan): pakai jalur lama.
  if (error.code === "42883" || error.code === "PGRST202") {
    const { data: balanceData, error: balanceError } = await admin.rpc("get_user_credit_balance", {
      p_user_id: params.userId,
    });
    if (balanceError) throw balanceError;
    const balance = (balanceData as number | null) ?? 0;
    if (balance < params.amount) {
      throw new Error(
        `Kredit tidak cukup. Butuh ${params.amount.toLocaleString("id-ID")} kredit, tersisa ${balance.toLocaleString("id-ID")}.`
      );
    }
    const { error: ledgerError } = await admin.from("credit_ledger").insert({
      user_id: params.userId,
      kind: "generate",
      amount: -params.amount,
      reference: params.reference,
      generation_id: params.generationId,
      description: params.description,
    });
    if (ledgerError) throw ledgerError;
    return;
  }

  throw new Error(creditErrorMessage(error) ?? error.message);
}

/**
 * Helper untuk membuat job generasi (dipakai route handler & edge function).
 * Menangani: validasi gaya + saldo, upload foto input ke bucket privat,
 * insert job (status=pending), dan potong kredit lewat credit_ledger.
 */
export async function createGenerationJob(params: {
  userId: string;
  styleId: string;
  inputImageBuffer: Buffer | Uint8Array;
  inputImageMime: string;
  prompt?: string | null;
  negativePrompt?: string | null;
  seed?: number | null;
  variants?: number;
  size?: string | null;
  quality?: string | null;
}): Promise<{ jobId: string; creditCost: number }> {
  const admin = createAdminClient();
  assertProviderReady();

  const { data: style, error: styleError } = await admin
    .from("cosplay_styles")
    .select("id, name, credit_cost, prompt_template, negative_prompt")
    .eq("id", params.styleId)
    .eq("is_active", true)
    .maybeSingle();

  if (styleError) throw styleError;
  if (!style) throw new Error("Style tidak ditemukan atau tidak aktif.");

  // Rakit prompt final dari template gaya; tambahan user ditempel di belakang.
  const template = (style.prompt_template ?? "").replace("{subject}", "a person");
  const extra = (params.prompt ?? "").trim();
  const finalPrompt = [template, extra].filter(Boolean).join(", ") ||
    "cosplay portrait, high detail, cinematic lighting";
  const finalNegative = params.negativePrompt?.trim() || style.negative_prompt || null;

  // Validasi isi file di jalur bersama: semua pemanggil (route & server
  // action) dapat proteksi yang sama.
  if (params.inputImageBuffer.byteLength === 0) {
    throw new Error("Foto kosong. Pilih file lain.");
  }
  if (params.inputImageBuffer.byteLength > MAX_INPUT_IMAGE_BYTES) {
    throw new Error("Ukuran file terlalu besar. Maksimal 10 MB.");
  }
  const detectedMime = sniffImageMime(params.inputImageBuffer);
  if (!detectedMime) {
    throw new Error("Isi file bukan gambar JPG, PNG, atau WebP yang valid.");
  }
  const declaredMime = (params.inputImageMime || "").toLowerCase();
  if (declaredMime && declaredMime !== detectedMime) {
    throw new Error("Tipe file tidak cocok dengan isinya.");
  }
  const inputImageMime: AllowedImageMime = detectedMime;

  const variants = parseVariantCount(params.variants, 1);
  const creditCost = totalCreditCost(style.credit_cost, variants);
  if (creditCost <= 0) {
    throw new Error("Biaya kredit gaya ini tidak valid. Hubungi admin.");
  }

  // Upload foto input ke bucket privat.
  const ext = inputImageMime === "image/png" ? "png" : inputImageMime === "image/webp" ? "webp" : "jpg";
  const inputImagePath = `${params.userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const { error: uploadError } = await admin.storage
    .from("cosplay-inputs")
    .upload(inputImagePath, params.inputImageBuffer, {
      contentType: inputImageMime,
      upsert: false,
    });

  if (uploadError) {
    console.error("Upload foto input gagal:", uploadError);
    throw new Error("Gagal mengunggah foto. Coba lagi.");
  }

  const { data: job, error: jobError } = await admin
    .from("cosplay_generations")
    .insert({
      user_id: params.userId,
      style_id: params.styleId,
      input_image_path: inputImagePath,
      input_mime_type: inputImageMime,
      prompt: finalPrompt,
      negative_prompt: finalNegative,
      seed: params.seed ?? null,
      variants,
      credit_cost: creditCost,
      status: "pending",
    })
    .select("id")
    .single();

  if (jobError) {
    await admin.storage.from("cosplay-inputs").remove([inputImagePath]);
    throw jobError;
  }

  // Debit atomik (row lock per user) supaya saldo tidak bisa negatif saat
  // dua request berjalan bersamaan.
  try {
    await debitCredit({
      userId: params.userId,
      amount: creditCost,
      reference: `generate:${job.id}`,
      generationId: job.id,
      description: `Generate ${style.name} x${variants}`,
    });
  } catch (debitError) {
    await admin.from("cosplay_generations").delete().eq("id", job.id);
    await admin.storage.from("cosplay-inputs").remove([inputImagePath]);
    throw debitError;
  }

  return { jobId: job.id, creditCost };
}

/**
 * Proses satu job generasi (dipanggil Edge Function).
 * Flow:
 * 1. Update status -> processing
 * 2. Baca input image dari storage
 * 3. Panggil provider
 * 4. Simpan output ke storage
 * 5. Update job -> succeeded/failed
 * 6. Kalau failed & credit_cost > 0 -> panggil refund_credit
 */
export async function processGenerationJob(jobId: string): Promise<void> {
  const admin = createAdminClient();

  // 1. Ambil job detail
  const { data: job, error: jobError } = await admin
    .from("cosplay_generations")
    .select("*")
    .eq("id", jobId)
    .maybeSingle();

  if (jobError) throw jobError;
  if (!job) throw new Error(`Job ${jobId} tidak ditemukan`);
  if (job.status !== "pending") {
    console.log(`Job ${jobId} status=${job.status}, skip`);
    return;
  }

  try {
    // Provider diambil DI DALAM try: konfigurasi yang salah harus menandai job
    // failed dan mengembalikan kredit, bukan meninggalkan job 'pending' dengan
    // saldo pengguna sudah terpotong.
    const provider = getActiveProvider();

    // 2. Update status -> processing
    const { error: processingError } = await admin
      .from("cosplay_generations")
      .update({ status: "processing" })
      .eq("id", jobId);
    if (processingError) {
      // Tanpa status processing, job bisa diproses dua kali oleh worker lain.
      console.error(`[cosplay-gen] Gagal set processing job ${jobId}:`, processingError);
      throw new Error(`Gagal memperbarui status job: ${processingError.message}`);
    }

    // 3. Baca input image dari storage
    const { data: fileData, error: downloadError } = await admin.storage
      .from("cosplay-inputs")
      .download(job.input_image_path);

    if (downloadError) throw downloadError;
    const inputBytes = new Uint8Array(await fileData.arrayBuffer());

    // 4. Siapkan request provider
    const request = {
      jobId: job.id,
      inputImagePath: job.input_image_path,
      inputImageBytes: inputBytes,
      inputMimeType: job.input_mime_type,
      prompt: job.prompt,
      negativePrompt: job.negative_prompt ?? undefined,
      seed: job.seed ?? undefined,
      variants: job.variants,
      model: job.model ?? undefined,
    } satisfies GenerationRequest;

    // 5. Panggil provider
    const start = Date.now();
    const result = await provider.generate(request);
    const durationMs = Date.now() - start;

    // 6. Simpan output images ke storage
    const outputImages = [];
    for (let i = 0; i < result.images.length; i++) {
      const img = result.images[i];
      const ext = img.mimeType === "image/png" ? "png" : img.mimeType === "image/jpeg" ? "jpg" : "webp";
      const outputPath = `${job.user_id}/${job.id}-${i + 1}.${ext}`;

      const { error: uploadError } = await admin.storage
        .from("cosplay-outputs")
        .upload(outputPath, img.bytes, {
          contentType: img.mimeType,
          upsert: false,
        });

      if (uploadError) throw uploadError;

      outputImages.push({
        path: outputPath,
        mimeType: img.mimeType,
        seed: img.seed ?? null,
        meta: img.meta ?? null,
      });
    }

    // 7. Update job -> succeeded. Supabase mengembalikan error sebagai NILAI,
    // bukan exception: tanpa dicek, job bisa tertahan 'processing' selamanya.
    const { error: successError } = await admin
      .from("cosplay_generations")
      .update({
        status: "succeeded",
        provider: result.provider,
        model: result.model,
        provider_cost_usd: result.providerCostUsd ?? null,
        duration_ms: durationMs,
        result_images: outputImages,
        completed_at: new Date().toISOString(),
      })
      .eq("id", jobId);

    if (successError) {
      console.error(`[cosplay-gen] Gagal menandai succeeded job ${jobId}:`, successError);
      throw new Error(`Gagal menyimpan hasil generasi: ${successError.message}`);
    }

    console.log(`[cosplay-gen] Job ${jobId} succeeded (${result.images.length} images, ${durationMs}ms)`);
  } catch (error) {
    // Handle error
    const errorCode = error instanceof Error ? mapErrorCode(error) : "internal";
    const detail = error instanceof Error ? error.message : String(error);

    console.error(`[cosplay-gen] Job ${jobId} failed:`, error);

    const { error: failError } = await admin
      .from("cosplay_generations")
      .update({
        status: "failed",
        error_code: errorCode,
        error_detail: detail,
        completed_at: new Date().toISOString(),
      })
      .eq("id", jobId);

    if (failError) {
      console.error(`[cosplay-gen] Gagal menandai failed job ${jobId}:`, failError);
    }

    // Refund kredit kalau gagal & credit_cost > 0. Dipanggil walau update
    // status di atas gagal: refund_credit menolak kalau status bukan 'failed',
    // jadi aman dan bisa diulang.
    if (job.credit_cost > 0) {
      const refund = await refundGenerationCredit(jobId);
      if (!refund.ok) {
        // Job tetap failed & kredit belum kembali: tandai jelas supaya bisa
        // direkonsiliasi (panggil refundGenerationCredit(jobId) lagi).
        console.error(`[cosplay-gen] REFUND_PENDING job ${jobId}: ${refund.message}`);
      }
    }

    // Lempar supaya pemanggil (Edge Function/route) tahu job gagal, bukan
    // menganggap proses selesai normal.
    if (failError) {
      throw new Error(`Job gagal dan status gagal tidak tersimpan: ${failError.message}`);
    }
  }
}

/**
 * Kembalikan kredit untuk job yang sudah berstatus failed. Idempoten (refund
 * memakai reference unik per generation), jadi aman dipanggil ulang saat
 * rekonsiliasi. Error Supabase berupa NILAI, bukan exception — selalu dicek.
 */
export async function refundGenerationCredit(
  jobId: string
): Promise<{ ok: true } | { ok: false; message: string }> {
  const admin = createAdminClient();
  const { error } = await admin.rpc("refund_credit", { p_generation_id: jobId });
  if (error) {
    console.error(`[cosplay-gen] Refund gagal untuk job ${jobId}:`, error);
    return { ok: false, message: `${error.code ?? "error"}: ${error.message}` };
  }
  return { ok: true };
}

/** Terjemahkan kode error provider menjadi pesan yang bisa ditindaklanjuti. */
export function friendlyGenerationError(code: string | null, detail: string | null) {
  switch (code) {
    case "not_configured":
      return "Layanan AI belum dikonfigurasi atau API key tidak valid. Hubungi admin.";
    case "invalid_input":
      return "Foto tidak bisa diproses. Coba foto lain dengan format JPG/PNG/WebP.";
    case "content_rejected":
      return "Foto ditolak filter keamanan penyedia AI. Coba foto lain.";
    case "insufficient_credit":
      return "Kredit tidak cukup untuk generate ini.";
    case "provider_unavailable":
      return "Layanan AI sedang tidak tersedia atau kena limit. Coba lagi sebentar.";
    case "timeout":
      return "Proses AI melebihi batas waktu. Coba lagi.";
    default:
      return detail ? `Gagal generate: ${detail.slice(0, 200)}` : "Gagal generate. Coba lagi.";
  }
}

/**
 * Selamatkan job yang tertahan `pending`/`processing` (request terputus,
 * worker mati, atau platform mematikan fungsi sebelum selesai): tandai failed
 * lalu kembalikan kredit. Idempoten, aman dipanggil berulang.
 */
export async function reconcileStaleGeneration(
  jobId: string,
  olderThanMinutes = 10
): Promise<"moved" | "untouched"> {
  const admin = createAdminClient();
  const { data: job, error } = await admin
    .from("cosplay_generations")
    .select("id, status, created_at, credit_cost")
    .eq("id", jobId)
    .maybeSingle();

  if (error) {
    console.error(`[cosplay-gen] Reconcile job ${jobId} gagal baca:`, error);
    return "untouched";
  }
  if (!job || !["pending", "processing"].includes(job.status)) return "untouched";

  const ageMs = Date.now() - new Date(job.created_at).getTime();
  if (!Number.isFinite(ageMs) || ageMs < olderThanMinutes * 60_000) return "untouched";

  const { error: failError } = await admin
    .from("cosplay_generations")
    .update({
      status: "failed",
      error_code: "timeout",
      error_detail: "Proses generate tidak selesai. Kredit dikembalikan otomatis.",
      completed_at: new Date().toISOString(),
    })
    .eq("id", jobId)
    .in("status", ["pending", "processing"]);

  if (failError) {
    console.error(`[cosplay-gen] Reconcile job ${jobId} gagal tandai failed:`, failError);
    return "untouched";
  }

  if (job.credit_cost > 0) {
    const refund = await refundGenerationCredit(jobId);
    if (!refund.ok) console.error(`[cosplay-gen] REFUND_PENDING job ${jobId}: ${refund.message}`);
  }
  return "moved";
}

/**
 * Mapping error ke kode standar.
 */
function mapErrorCode(error: Error): GenerationErrorCode {
  const msg = error.message.toLowerCase();
  if (msg.includes("not configured") || msg.includes("api key") || msg.includes("tidak dikenal")) return "not_configured";
  if (msg.includes("invalid input") || msg.includes("format") || msg.includes("size")) return "invalid_input";
  if (msg.includes("nsfw") || msg.includes("content policy") || msg.includes("rejected")) return "content_rejected";
  if (msg.includes("insufficient credit") || msg.includes("quota")) return "insufficient_credit";
  if (msg.includes("rate limit") || msg.includes("unavailable") || msg.includes("503") || msg.includes("502")) return "provider_unavailable";
  if (msg.includes("timeout") || msg.includes("timed out")) return "timeout";
  return "internal";
}