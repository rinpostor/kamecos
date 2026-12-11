import { NextResponse } from "next/server";

import { getAuthProfile } from "@/lib/auth/guards";
import { sendUserMessage } from "@/lib/support/chat";

/** Kirim pesan bantuan dari pengguna yang sedang login. */
export async function POST(req: Request) {
  const user = await getAuthProfile();
  if (!user) {
    return NextResponse.json({ ok: false, error: "login_required" }, { status: 401 });
  }

  const payload = (await req.json().catch(() => null)) as { body?: unknown } | null;
  try {
    const message = await sendUserMessage(user.id, payload?.body);
    return NextResponse.json({ ok: true, message });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Pesan gagal dikirim.";
    const status = message.includes("maksimal") || message.includes("kosong") ? 400 : 500;
    if (status === 500) console.error("Gagal mengirim chat bantuan:", error);
    return NextResponse.json({ ok: false, error: message }, { status });
  }
}
