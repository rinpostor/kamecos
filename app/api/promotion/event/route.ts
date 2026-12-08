import { NextResponse } from "next/server";

import { recordPromotionEvent, type PromotionEventType } from "@/lib/promotion";
import { clientIp, rateLimit } from "@/lib/rate-limit";

/** Event yang boleh dikirim dari browser. Booking events dicatat server-side. */
const CLIENT_EVENTS: PromotionEventType[] = ["impression", "profile_click"];

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Mencatat impresi/klik slot promosi.
 * Penulisan memakai service role (bukan RLS pengunjung), sehingga anon pun bisa
 * mengirim event tanpa bisa membaca atau mengubah data milik kameko.
 */
export async function POST(request: Request) {
  // Rate limit: 60 event per menit per IP (impresi + klik digabung).
  if (!rateLimit(`promotion-event:${clientIp(request)}`, 60, 60_000)) {
    return NextResponse.json({ ok: false }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const payload = body as {
    kamekoId?: unknown;
    eventType?: unknown;
    placement?: unknown;
  };

  const kamekoId = String(payload.kamekoId ?? "");
  const eventType = String(payload.eventType ?? "") as PromotionEventType;
  const placement = payload.placement === "home" ? "home" : "discovery";

  if (!UUID_RE.test(kamekoId) || !CLIENT_EVENTS.includes(eventType)) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  // Fire-and-forget: kegagalan pencatatan tidak boleh mengganggu halaman.
  void recordPromotionEvent(kamekoId, eventType, { placement });
  return NextResponse.json({ ok: true });
}
