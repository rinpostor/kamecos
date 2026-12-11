import { NextResponse } from "next/server";

import { requireAuth } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  friendlyGenerationError,
  reconcileStaleGeneration,
} from "@/lib/cosplay-gen/job-helpers";

/**
 * Status job generasi untuk polling klien. Sekaligus menyelamatkan job yang
 * tertahan terlalu lama: ditandai failed dan kreditnya dikembalikan.
 */
export async function GET(req: Request) {
  const user = await requireAuth();
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!id) {
    return NextResponse.json({ ok: false, error: "ID job wajib diisi." }, { status: 400 });
  }

  const admin = createAdminClient();

  // Job yang tidak selesai dalam 10 menit dianggap gagal (kredit kembali).
  await reconcileStaleGeneration(id, 10);

  const { data: job, error } = await admin
    .from("cosplay_generations")
    .select("id, user_id, status, error_code, error_detail, credit_cost")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("Gagal membaca status job:", error);
    return NextResponse.json({ ok: false, error: "Gagal membaca status job." }, { status: 500 });
  }
  if (!job || job.user_id !== user.id) {
    return NextResponse.json({ ok: false, error: "Job tidak ditemukan." }, { status: 404 });
  }

  const failed = job.status === "failed";
  return NextResponse.json({
    ok: job.status === "succeeded",
    jobId: job.id,
    status: job.status,
    error: failed ? friendlyGenerationError(job.error_code, job.error_detail) : null,
  });
}
