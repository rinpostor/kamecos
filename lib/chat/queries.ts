import "server-only";

import { createClient } from "@/lib/supabase/server";

export type ChatMessageRow = {
  id: string;
  thread_id: string;
  sender_id: string;
  body: string;
  created_at: string;
  sender_name: string | null;
};

export type ChatThreadRow = {
  id: string;
  booking_id: string;
  created_at: string;
  last_message_at: string;
};

/** Ambil thread untuk booking tertentu (null jika belum ada).
 *  RLS memastikan hanya peserta booking yang sudah dibayar yang bisa lihat.
 */
export async function getChatThreadForBooking(
  bookingId: string
): Promise<ChatThreadRow | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("chat_threads")
    .select("id, booking_id, created_at, last_message_at")
    .eq("booking_id", bookingId)
    .maybeSingle();
  return (data as ChatThreadRow | null) ?? null;
}

/** Ambil pesan dalam thread, diurutkan dari yang terlama.
 *  RLS memastikan hanya peserta booking yang sudah dibayar yang bisa lihat.
 *  Relasi to-one sender:profiles(full_name) mengembalikan object, bukan array.
 */
export async function getChatMessages(threadId: string): Promise<ChatMessageRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("chat_messages")
    .select("id, thread_id, sender_id, body, created_at, sender:profiles(full_name)")
    .eq("thread_id", threadId)
    .order("created_at", { ascending: true });

  const rows = (data ?? []) as Array<{
    id: string;
    thread_id: string;
    sender_id: string;
    body: string;
    created_at: string;
    sender: unknown;
  }>;

  return rows.map((r) => {
    const sender = r.sender as { full_name: string | null } | null;
    const senderName =
      sender && !Array.isArray(sender) ? sender.full_name : null;
    return {
      id: r.id,
      thread_id: r.thread_id,
      sender_id: r.sender_id,
      body: r.body,
      created_at: r.created_at,
      sender_name: senderName,
    };
  });
}
