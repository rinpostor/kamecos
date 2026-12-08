import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ generationId: string; index: string }> }
) {
  const { generationId, index } = await params;
  const idx = parseInt(index, 10);

  if (isNaN(idx)) {
    return new NextResponse("Invalid index", { status: 400 });
  }

  const supabase = await createClient();

  // Ambil job & verifikasi akses
  const { data: job, error: jobError } = await supabase
    .from("cosplay_generations")
    .select("id, user_id, result_images")
    .eq("id", generationId)
    .maybeSingle();

  if (jobError || !job) {
    return new NextResponse("Not found", { status: 404 });
  }

  // Verifikasi ownership (user hanya bisa akses milik sendiri)
  // Supabase auth context sudah di-handle oleh createClient()
  // Tapi double-check:
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || job.user_id !== user.id) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  const images = job.result_images as Array<{ path: string; mimeType: string }> | null;
  if (!images || images.length === 0) {
    return new NextResponse("No images", { status: 404 });
  }

  if (idx < 0 || idx >= images.length) {
    return new NextResponse("Index out of range", { status: 404 });
  }

  const image = images[idx];

  // Buat signed URL (valid 1 jam)
  const supabaseAdmin = (await import("@/lib/supabase/admin")).createAdminClient();
  const { data: signedUrlData, error } = await supabaseAdmin.storage
    .from("cosplay-outputs")
    .createSignedUrl(image.path, 3600); // 1 jam

  if (error || !signedUrlData?.signedUrl) {
    console.error("Signed URL error:", error);
    return new NextResponse("Failed to generate URL", { status: 500 });
  }

  // Redirect ke signed URL dengan Cache-Control privat: boleh disimpan browser
  // sesaat (max-age=300) tapi tidak pernah di cache bersama/proxy.
  const redirectResponse = NextResponse.redirect(signedUrlData.signedUrl);
  redirectResponse.headers.set("Cache-Control", "private, max-age=300");
  return redirectResponse;
}
