"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { sendChatMessage } from "@/lib/chat/actions";
import { createClient } from "@/lib/supabase/client";
import { initialChatActionState, type ChatMessage } from "@/lib/chat/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";

type ChatPanelProps = {
  bookingId: string;
  threadId: string | null;
  messages: ChatMessage[];
  myId: string;
  myName: string | null;
  partnerName: string | null;
  isPaid: boolean;
  isParticipant: boolean;
};

const MAX_BODY = 2000;
const POLL_INTERVAL_MS = 15000;

function formatTimeId(iso: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function ChatPanel({
  bookingId,
  threadId,
  messages: initialMessages,
  myId,
  myName,
  partnerName,
  isPaid,
  isParticipant,
}: ChatPanelProps) {
  const router = useRouter();
  const [state, formAction, isPending] = useActionState(
    sendChatMessage,
    initialChatActionState
  );
  // Pesan yang tiba lewat Realtime disimpan terpisah dari props server.
  // Gabungan keduanya dihitung saat render (derived state) supaya pesan baru
  // dari router.refresh()/revalidatePath langsung tampil tanpa menyalin state.
  const [liveMessages, setLiveMessages] = useState<ChatMessage[]>([]);
  const [live, setLive] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const scrollBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const messagesById = new Map<string, ChatMessage>();
  for (const m of liveMessages) messagesById.set(m.id, m);
  // Versi server menang agar sender_name dari embed profiles ikut terisi.
  for (const m of initialMessages) messagesById.set(m.id, m);
  const displayMessages = Array.from(messagesById.values()).sort((a, b) =>
    a.created_at.localeCompare(b.created_at)
  );

  useEffect(() => {
    scrollBottom();
  }, [displayMessages.length]);

  // Realtime subscription ke thread yang sedang dibuka
  useEffect(() => {
    if (!threadId || !isPaid) return;

    const supabase = createClient();
    const channel = supabase.channel(`chat-thread-${threadId}`);
    channelRef.current = channel;

    channel
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_messages",
          filter: `thread_id=eq.${threadId}`,
        },
        (payload) => {
          const raw = payload.new as Partial<ChatMessage> | null;
          if (!raw?.id) return;
          // Payload Realtime hanya berisi kolom baris (tanpa embed profiles),
          // jadi sender_name diisi null dan UI memakai nama pasangan/myName.
          const newMsg: ChatMessage = {
            id: raw.id,
            thread_id: raw.thread_id ?? threadId,
            sender_id: raw.sender_id ?? "",
            body: raw.body ?? "",
            created_at: raw.created_at ?? new Date().toISOString(),
            sender_name: null,
          };
          setLive(true);
          setLiveMessages((prev) => {
            if (prev.some((m) => m.id === newMsg.id)) return prev;
            return [...prev, newMsg];
          });
        }
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setLive(true);
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setLive(false);
        }
      });

    return () => {
      channelRef.current = null;
      supabase.removeChannel(channel);
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [threadId, isPaid]);

  // Fallback polling: refresh halaman via router.refresh() selama belum live
  useEffect(() => {
    if (!threadId || !isPaid || live) return;
    pollRef.current = setInterval(() => {
      router.refresh();
    }, POLL_INTERVAL_MS);
    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [threadId, isPaid, live, router]);

  if (!isPaid || !isParticipant) {
    return (
      <Card className="mb-4">
        <CardHeader>
          <CardTitle>Obrolan</CardTitle>
        </CardHeader>
        <CardContent className="p-6 text-center text-sm">
          <p className="mb-2">Chat terbuka setelah pembayaran lunas.</p>
          <p className="text-muted-foreground">
            Selesaikan pembayaran booking ini terlebih dahulu agar bisa
            berobrol dengan {partnerName ?? "pasangan booking"}.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="flex flex-col h-full">
      <CardHeader>
        <CardTitle>
          Obrolan dengan {partnerName ?? "Pasangan Booking"}
        </CardTitle>
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          {live ? (
            <span className="flex items-center gap-1">
              <span
                className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"
                aria-hidden="true"
              />
              Live
            </span>
          ) : (
            <span>Menyambung</span>
          )}
        </div>
      </CardHeader>
      <CardContent className="flex-1 min-h-[300px] flex flex-col p-4">
        {state.status === "error" && state.message && (
          <div
            role="alert"
            className="mb-3 rounded border border-destructive/50 bg-destructive/10 p-2 text-sm text-destructive"
          >
            {state.message}
          </div>
        )}
        {displayMessages.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground text-sm">
            <p>Belum ada pesan.</p>
            <p className="mt-1">Sampaikan rencana meeting di sini.</p>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto space-y-3">
            {displayMessages.map((m) => (
              <div
                key={m.id}
                className={`flex ${
                  m.sender_id === myId ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${
                    m.sender_id === myId
                      ? "bg-gradient-to-r from-secondary to-accent text-foreground border border-blue-200 rounded-tr-none"
                      : "bg-muted text-foreground rounded-tl-none"
                  }`}
                >
                  {m.body}
                </div>
                <div className={`text-[10px] ${
                  m.sender_id === myId ? "text-right" : "text-left"
                }`}>
                  {m.sender_id === myId
                    ? myName ?? "Anda"
                    : m.sender_name ?? partnerName ?? "Pasangan"}
                  · {formatTimeId(m.created_at)}
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>
        )}
      </CardContent>
      <form action={formAction} className="p-3 space-y-2">
        <Separator orientation="horizontal" className="my-1" />
        <input type="hidden" name="bookingId" value={bookingId} />
        <div className="flex items-center gap-2">
          <Input
            name="body"
            placeholder="Ketik pesan…"
            maxLength={MAX_BODY}
            disabled={isPending}
            className="flex-1 min-h-[36px]"
          />
          <Button
            type="submit"
            disabled={isPending}
            className="min-h-auto px-4"
          >
            Kirim Pesan
          </Button>
        </div>
        {state.status === "success" && state.message && (
          <p className="text-xs text-muted-foreground" role="status">
            {state.message}
          </p>
        )}
      </form>
    </Card>
  );
}
