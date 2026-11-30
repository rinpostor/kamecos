"use server";

import { revalidatePath } from "next/cache";

import { requireAuth } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import type { ChatActionState } from "@/lib/chat/types";

const MAX_BODY = 2000;

function failure(message: string): ChatActionState {
  return { status: "error", message };
}

function success(message: string): ChatActionState {
  return { status: "success", message };
}

/** Kirim pesan chat. Hanya peserta booking yang sudah dibayar yang bisa kirim.
 *  Thread diselesaikan dari booking_id di server (client tidak boleh menentukan).
 *  Thread dibuat lazily saat pesan pertama dikirim. Race dua peserta diatasi
 *  dengan tangkap error 23505 (unique_violation) lalu select ulang.
 */
export async function sendChatMessage(
  _previous: ChatActionState,
  formData: FormData,
): Promise<ChatActionState> {
  const viewer = await requireAuth();

  const body = String(formData.get("body") ?? "").trim();
  const bookingId = String(formData.get("bookingId") ?? "").trim();

  if (!bookingId) {
    return failure("ID booking tidak valid.");
  }
  if (!body) {
    return failure("Pesan tidak boleh kosong.");
  }
  if (body.length > MAX_BODY) {
    return failure(`Pesan terlalu panjang (maksimal ${MAX_BODY} karakter).`);
  }

  const supabase = await createClient();

  const { data: booking, error: bErr } = await supabase
    .from("bookings")
    .select("payment_status, cosplayer_id, kameko_id")
    .eq("id", bookingId)
    .single();

  if (bErr || !booking) {
    return failure("Booking tidak ditemukan.");
  }

  const isParticipant =
    booking.cosplayer_id === viewer.id || booking.kameko_id === viewer.id;
  if (!isParticipant || booking.payment_status !== "dibayar") {
    return failure(
      "Chat hanya tersedia setelah pembayaran lunas untuk kedua pihak booking."
    );
  }

  // Resolusi thread dari booking_id (server-side, bukan dari client)
  let threadId: string | null = null;
  const { data: existing } = await supabase
    .from("chat_threads")
    .select("id")
    .eq("booking_id", bookingId)
    .maybeSingle();

  if (existing) {
    threadId = existing.id;
  } else {
    const { data: created, error: cErr } = await supabase
      .from("chat_threads")
      .insert({ booking_id: bookingId })
      .select("id")
      .single();

    if (cErr && cErr.code === "23505") {
      // Race: peserta lain membuat thread secara bersamaan. Select ulang.
      const { data: retried } = await supabase
        .from("chat_threads")
        .select("id")
        .eq("booking_id", bookingId)
        .maybeSingle();
      threadId = retried?.id ?? null;
    } else if (!cErr && created) {
      threadId = created.id;
    }

    if (!threadId) {
      return failure("Gagal membuat thread chat.");
    }
  }

  // Insert pesan via user-scoped client (RLS ditegakkan, sender_id = auth.uid())
  const { error: mErr } = await supabase
    .from("chat_messages")
    .insert({
      thread_id: threadId,
      sender_id: viewer.id,
      body,
    });

  if (mErr) {
    return failure("Gagal mengirim pesan.");
  }

  revalidatePath(`/booking/${bookingId}/chat`);
  return success("Pesan terkirim.");
}
