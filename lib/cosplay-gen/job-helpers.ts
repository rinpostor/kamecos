import { createAdminClient } from "@/lib/supabase/admin";
import type { GenerationRequest, GenerationResult, GenerationErrorCode } from "./types";
import { getActiveProvider } from "./registry";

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

  const variants = params.variants ?? 1;
  const creditCost = (style.credit_cost ?? 3000) * variants;

  // Cek saldo kredit user.
  const { data: balanceData, error: balanceError } = await admin.rpc("get_user_credit_balance", {
    p_user_id: params.userId,
  });
  if (balanceError) throw balanceError;
  const balance = (balanceData as number | null) ?? 0;
  if (balance < creditCost) {
    throw new Error(
      `Kredit tidak cukup. Butuh ${creditCost.toLocaleString("id-ID")} kredit, tersisa ${balance.toLocaleString("id-ID")}.`
    );
  }

  // Upload foto input ke bucket privat.
  const ext = params.inputImageMime === "image/png" ? "png" : params.inputImageMime === "image/webp" ? "webp" : "jpg";
  const inputImagePath = `${params.userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const { error: uploadError } = await admin.storage
    .from("cosplay-inputs")
    .upload(inputImagePath, params.inputImageBuffer, {
      contentType: params.inputImageMime,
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
      input_mime_type: params.inputImageMime,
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

  const { error: ledgerError } = await admin.from("credit_ledger").insert({
    user_id: params.userId,
    kind: "generate",
    amount: -creditCost,
    reference: `generate:${job.id}:${Date.now()}`,
    generation_id: job.id,
    description: `Generate ${style.id} x${variants}`,
  });

  if (ledgerError) {
    await admin.from("cosplay_generations").delete().eq("id", job.id);
    await admin.storage.from("cosplay-inputs").remove([inputImagePath]);
    throw ledgerError;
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
  const provider = getActiveProvider();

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

  // 2. Update status -> processing
  await admin.from("cosplay_generations").update({ status: "processing" }).eq("id", jobId);

  try {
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

    // 7. Update job -> succeeded
    await admin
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

    console.log(`[cosplay-gen] Job ${jobId} succeeded (${result.images.length} images, ${durationMs}ms)`);
  } catch (error) {
    // Handle error
    const errorCode = error instanceof Error ? mapErrorCode(error) : "internal";
    const detail = error instanceof Error ? error.message : String(error);

    console.error(`[cosplay-gen] Job ${jobId} failed:`, error);

    await admin
      .from("cosplay_generations")
      .update({
        status: "failed",
        error_code: errorCode,
        error_detail: detail,
        completed_at: new Date().toISOString(),
      })
      .eq("id", jobId);

    // Refund kredit kalau gagal & credit_cost > 0
    if (job.credit_cost > 0) {
      try {
        await admin.rpc("refund_credit", { p_generation_id: jobId });
      } catch (e) {
        console.error(`Refund gagal untuk job ${jobId}:`, e);
      }
    }
  }
}

/**
 * Mapping error ke kode standar.
 */
function mapErrorCode(error: Error): GenerationErrorCode {
  const msg = error.message.toLowerCase();
  if (msg.includes("not configured") || msg.includes("api key")) return "not_configured";
  if (msg.includes("invalid input") || msg.includes("format") || msg.includes("size")) return "invalid_input";
  if (msg.includes("nsfw") || msg.includes("content policy") || msg.includes("rejected")) return "content_rejected";
  if (msg.includes("insufficient credit") || msg.includes("quota")) return "insufficient_credit";
  if (msg.includes("rate limit") || msg.includes("unavailable") || msg.includes("503") || msg.includes("502")) return "provider_unavailable";
  if (msg.includes("timeout") || msg.includes("timed out")) return "timeout";
  return "internal";
}