import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

/** Panjang maksimum satu pesan bantuan. */
export const SUPPORT_MESSAGE_MAX = 2000;

export type SupportSenderRole = "user" | "admin";

export type SupportMessage = {
  id: string;
  senderRole: SupportSenderRole;
  body: string;
  createdAt: string;
};

export type SupportThreadSummary = {
  id: string;
  userId: string;
  userName: string;
  userHandle: string | null;
  status: "open" | "closed";
  lastMessageAt: string;
  lastMessageRole: SupportSenderRole;
};

export type SupportThreadDetail = SupportThreadSummary & {
  messages: SupportMessage[];
};

/** Validasi isi pesan; lempar error yang bisa ditampilkan ke pengguna. */
export function normalizeSupportBody(value: unknown): string {
  const body = typeof value === "string" ? value.trim() : "";
  if (!body) throw new Error("Pesan tidak boleh kosong.");
  if (body.length > SUPPORT_MESSAGE_MAX) {
    throw new Error(`Pesan maksimal ${SUPPORT_MESSAGE_MAX} karakter.`);
  }
  return body;
}

/** ID thread milik pengguna; dibuat sekali saat pengguna pertama chat. */
async function getThreadId(userId: string): Promise<string> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("support_threads")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`Gagal membaca thread bantuan: ${error.message}`);
  if (data?.id) return String(data.id);

  const { data: created, error: insertError } = await admin
    .from("support_threads")
    .insert({ user_id: userId })
    .select("id")
    .single();
  if (insertError) throw new Error(`Gagal membuat thread bantuan: ${insertError.message}`);
  return String(created.id);
}

async function loadMessages(threadId: string): Promise<SupportMessage[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("support_messages")
    .select("id, sender_role, body, created_at")
    .eq("thread_id", threadId)
    .order("created_at", { ascending: true })
    .limit(300);
  if (error) throw new Error(`Gagal membaca pesan bantuan: ${error.message}`);
  return (data ?? []).map((row) => ({
    id: String(row.id),
    senderRole: row.sender_role === "admin" ? "admin" : "user",
    body: String(row.body),
    createdAt: String(row.created_at),
  }));
}

/** Thread + pesan milik pengguna; null bila belum pernah chat (tanpa membuat baris). */
export async function getUserThread(userId: string): Promise<SupportThreadDetail | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("support_threads")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`Gagal membaca thread bantuan: ${error.message}`);
  if (!data?.id) return null;

  const threadId = String(data.id);
  const messages = await loadMessages(threadId);
  return {
    id: threadId,
    userId,
    userName: "",
    userHandle: null,
    status: "open",
    lastMessageAt: messages.at(-1)?.createdAt ?? new Date().toISOString(),
    lastMessageRole: messages.at(-1)?.senderRole ?? "user",
    messages,
  };
}

/** Kirim pesan dari pengguna. */
export async function sendUserMessage(userId: string, rawBody: unknown): Promise<SupportMessage> {
  const body = normalizeSupportBody(rawBody);
  const threadId = await getThreadId(userId);
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("support_messages")
    .insert({ thread_id: threadId, sender_id: userId, sender_role: "user", body })
    .select("id, sender_role, body, created_at")
    .single();
  if (error) throw new Error(`Pesan gagal dikirim: ${error.message}`);
  return {
    id: String(data.id),
    senderRole: "user",
    body: String(data.body),
    createdAt: String(data.created_at),
  };
}

/** Daftar thread untuk dashboard admin, pesan pengguna terbaru di atas. */
export async function listSupportThreads(): Promise<SupportThreadSummary[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("support_threads")
    .select(
      "id, user_id, status, last_message_at, last_message_role, user:profiles!support_threads_user_id_fkey(full_name, handle)",
    )
    .order("last_message_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(`Gagal membaca daftar bantuan: ${error.message}`);
  return (data ?? []).map((row) => {
    const profile = row.user as { full_name?: string | null; handle?: string | null } | null;
    return {
      id: String(row.id),
      userId: String(row.user_id),
      userName: profile?.full_name?.trim() || "Pengguna",
      userHandle: profile?.handle ?? null,
      status: row.status === "closed" ? "closed" : "open",
      lastMessageAt: String(row.last_message_at),
      lastMessageRole: row.last_message_role === "admin" ? "admin" : "user",
    };
  });
}

/** Detail satu thread untuk admin. */
export async function getSupportThread(threadId: string): Promise<SupportThreadDetail | null> {
  const threads = await listSupportThreads();
  const thread = threads.find((t) => t.id === threadId);
  if (!thread) return null;
  return { ...thread, messages: await loadMessages(threadId) };
}

/** Balasan admin pada thread. */
export async function sendAdminMessage(
  adminId: string,
  threadId: string,
  rawBody: unknown,
): Promise<SupportMessage> {
  const body = normalizeSupportBody(rawBody);
  const admin = createAdminClient();
  const { data: thread } = await admin
    .from("support_threads")
    .select("id")
    .eq("id", threadId)
    .maybeSingle();
  if (!thread) throw new Error("Thread bantuan tidak ditemukan.");

  const { data, error } = await admin
    .from("support_messages")
    .insert({ thread_id: threadId, sender_id: adminId, sender_role: "admin", body })
    .select("id, sender_role, body, created_at")
    .single();
  if (error) throw new Error(`Balasan gagal dikirim: ${error.message}`);
  return {
    id: String(data.id),
    senderRole: "admin",
    body: String(data.body),
    createdAt: String(data.created_at),
  };
}

/** Tutup atau buka kembali thread. */
export async function setSupportThreadStatus(threadId: string, status: "open" | "closed") {
  const admin = createAdminClient();
  const { error } = await admin.from("support_threads").update({ status }).eq("id", threadId);
  if (error) throw new Error(`Gagal memperbarui status thread: ${error.message}`);
}
