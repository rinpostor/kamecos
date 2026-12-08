import { NextResponse } from "next/server";

import { requireAuth } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { createGenerationJob, parseVariantCount, processGenerationJob } from "@/lib/cosplay-gen/job-helpers";

function stringField(form: FormData, key: string, fallback = "") {
  const value = form.get(key);
  return typeof value === "string" ? value : fallback;
}

/** Terjemahkan kode error provider menjadi pesan yang bisa ditindaklanjuti. */
function friendlyError(code: string | null, detail: string | null) {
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

export async function POST(req: Request) {
  try {
    const user = await requireAuth();

    const form = await req.formData();
    const styleId = form.get("styleId");
    const file = form.get("file");
    const prompt = stringField(form, "prompt");
    const negativePrompt = stringField(form, "negativePrompt");
    const size = stringField(form, "size", "1024x1024");
    const quality = stringField(form, "quality", "standard");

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

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const mimeType = file.type || "image/jpeg";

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

    // Proses langsung agar pengguna mendapat hasil tanpa menunggu worker.
    await processGenerationJob(jobId);

    // processGenerationJob menangani error sendiri (tidak melempar), jadi
    // baca status akhir supaya UI tahu hasilnya berhasil atau gagal.
    const admin = createAdminClient();
    const { data: finished } = await admin
      .from("cosplay_generations")
      .select("status, error_code, error_detail")
      .eq("id", jobId)
      .maybeSingle();

    if (finished?.status !== "succeeded") {
      return NextResponse.json(
        {
          ok: false,
          jobId,
          code: finished?.error_code ?? "internal",
          error: friendlyError(finished?.error_code, finished?.error_detail),
        },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true, jobId });
  } catch (error) {
    console.error("Cosplay generate failed:", error);
    const msg = error instanceof Error ? error.message : "Gagal membuat job generasi.";
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
