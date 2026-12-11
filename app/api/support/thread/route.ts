import { NextResponse } from "next/server";

import { getAuthProfile } from "@/lib/auth/guards";
import { getUserThread } from "@/lib/support/chat";

/** Thread bantuan milik pengguna yang sedang login (dibuat bila belum ada). */
export async function GET() {
  const user = await getAuthProfile();
  if (!user) {
    return NextResponse.json({ ok: false, error: "login_required" }, { status: 401 });
  }

  try {
    const thread = await getUserThread(user.id);
    return NextResponse.json({ ok: true, thread }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Gagal memuat chat bantuan:", error);
    return NextResponse.json(
      { ok: false, error: "Chat bantuan belum dapat dimuat. Coba lagi." },
      { status: 500 },
    );
  }
}
