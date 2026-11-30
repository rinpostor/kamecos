import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * P2: Proteksi sign-out dari CSRF. Hanya terima POST dengan asal (origin)
 * yang cocok dengan host aplikasi; tolak request lintas-situs.
 */
export async function POST(request: Request) {
  const { origin, host } = new URL(request.url);

  const requestOrigin = request.headers.get("origin");
  const requestReferer = request.headers.get("referer");

  const sameOrigin =
    (requestOrigin && normalizeOrigin(requestOrigin) === host) ||
    (requestReferer && normalizeOrigin(new URL(requestReferer).origin) === host);

  if (!sameOrigin) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  const supabase = await createClient();
  await supabase.auth.signOut();

  return NextResponse.redirect(`${origin}/login`, { status: 303 });
}

function normalizeOrigin(o: string): string {
  return o.replace(/^https?:\/\//, "").replace(/\/$/, "");
}
