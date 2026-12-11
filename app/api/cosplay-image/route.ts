import { NextResponse, after } from "next/server";

import { requireAuth } from "@/lib/auth/guards";
import {
  ALLOWED_INPUT_IMAGE_MIMES,
  MAX_INPUT_IMAGE_BYTES,
  createGenerationJob,
  parseVariantCount,
  processGenerationJob,
  reconcileStaleGeneration,
  sniffImageMime,
} from "@/lib/cosplay-gen/job-helpers";

/** Beri ruang untuk pemrosesan latar (after) selama platform mengizinkan. */
export const maxDuration = 300;

function stringField(form: FormData, key: string, fallback = "") {
  const value = form.get(key);
  return typeof value === "string" ? value : fallback;
}

/** Toleransi overhead multipart (boundary + field teks). */
const MAX_BODY_BYTES = MAX_INPUT_IMAGE_BYTES + 1024 * 1024;

function badRequest(message: string, status = 400) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth();

    // Tolak lebih awal sebelum body multipart di-buffer seluruhnya.
    const contentLength = Number(req.headers.get("content-length") ?? "0");
    if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
      return badRequest("Ukuran file terlalu besar. Maksimal 10 MB.", 413);
    }

    const form = await req.formData();
    const styleId = form.get("styleId");
    const file = form.get("file");
    const prompt = stringField(form, "prompt");
    const negativePrompt = stringField(form, "negativePrompt");
    const size = stringField(form, "size", "1024x1024");
    const quality = stringField(form, "quality", "standard");

    // Prompt wajib: template gaya saja tidak cukup untuk menebak keinginan user.
    if (!prompt.trim()) {
      return badRequest("Prompt wajib diisi.");
    }
    if (prompt.length > 500) {
      return badRequest("Prompt maksimal 500 karakter.");
    }

    if (typeof styleId !== "string" || !styleId) {
      return NextResponse.json({ ok: false, error: "Style wajib dipilih." }, { status: 400 });
    }
    if (!(file instanceof File)) {
      return NextResponse.json({ ok: false, error: "Foto referensi wajib diupload." }, { status: 400 });
    }

    // Variasi wajib bilangan bulat 1..4. Nilai negatif/aneh ditolak 400,
    // bukan diam-diam dijadikan biaya negatif (kredit bertambah).
    let variants: number;
    try {
      variants = parseVariantCount(form.get("variants"), 1);
    } catch (e) {
      return NextResponse.json(
        { ok: false, error: e instanceof Error ? e.message : "Jumlah variasi tidak valid." },
        { status: 400 }
      );
    }

    if (file.size === 0) {
      return badRequest("Foto kosong. Pilih file lain.");
    }
    if (file.size > MAX_INPUT_IMAGE_BYTES) {
      return badRequest("Ukuran file terlalu besar. Maksimal 10 MB.", 413);
    }

    const declared = (file.type || "").toLowerCase();
    if (
      declared &&
      !ALLOWED_INPUT_IMAGE_MIMES.includes(declared as (typeof ALLOWED_INPUT_IMAGE_MIMES)[number])
    ) {
      return badRequest("Format foto harus JPG, PNG, atau WebP.");
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const mimeType = sniffImageMime(new Uint8Array(arrayBuffer));

    if (!mimeType) {
      return badRequest("Isi file bukan gambar JPG, PNG, atau WebP yang valid.");
    }
    if (declared && declared !== mimeType) {
      return badRequest("Tipe file tidak cocok dengan isinya.");
    }

    const { jobId } = await createGenerationJob({
      userId: user.id,
      styleId,
      inputImageBuffer: buffer,
      inputImageMime: mimeType,
      prompt,
      negativePrompt,
      variants,
      size,
      quality,
    });

    // Jangan menahan request selama panggilan provider. Dulu proses di-await
    // di sini, sehingga platform yang mematikan fungsi lebih dulu membuat
    // browser menerima "Failed to fetch" padahal kredit sudah terpotong dan
    // job tertahan 'processing' tanpa refund. Sekarang respons dikirim dulu,
    // pemrosesan jalan setelahnya, dan klien memantau status job.
    after(async () => {
      try {
        await processGenerationJob(jobId);
      } catch (error) {
        console.error(`Proses job ${jobId} gagal total:`, error);
        // Selamatkan kalau job masih tertahan: tandai failed + refund.
        await reconcileStaleGeneration(jobId, 0);
      }
    });

    return NextResponse.json({ ok: true, jobId, status: "processing" }, { status: 202 });
  } catch (error) {
    console.error("Cosplay generate failed:", error);
    const msg = error instanceof Error ? error.message : "Gagal membuat job generasi.";
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
