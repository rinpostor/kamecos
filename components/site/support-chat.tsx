"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

type Message = {
  id: string;
  senderRole: "user" | "admin";
  body: string;
  createdAt: string;
};

type ThreadResponse =
  | { ok: true; thread: { id: string; messages: Message[] } | null }
  | { ok: false; error: string };

const POLL_MS = 8000;

function timeLabel(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}

/**
 * Bubble bantuan: chat dalam aplikasi. Pesan masuk ke dashboard admin
 * (tab Bantuan), bukan ke WhatsApp.
 */
const HIDDEN_PREFIXES = ["/admin", "/login", "/daftar", "/lupa-password", "/reset-password"];

export function SupportChat() {
  const pathname = usePathname();
  const hidden = HIDDEN_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [needLogin, setNeedLogin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [hasNews, setHasNews] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);
  const openRef = useRef(open);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const res = await fetch("/api/support/thread", { cache: "no-store" });
      if (res.status === 401) {
        setNeedLogin(true);
        return;
      }
      const data = (await res.json().catch(() => null)) as ThreadResponse | null;
      if (!data?.ok) {
        if (!quiet) setError("Chat bantuan belum dapat dimuat.");
        return;
      }
      setNeedLogin(false);
      setError(null);
      const incoming = data.thread?.messages ?? [];
      setMessages(incoming);
      if (!openRef.current) {
        setHasNews(incoming.at(-1)?.senderRole === "admin");
      }
    } catch {
      if (!quiet) setError("Koneksi gagal. Coba lagi.");
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const kickoff = setTimeout(() => void load(true), 0);
    const timer = setInterval(() => void load(true), 30_000);
    return () => {
      clearTimeout(kickoff);
      clearInterval(timer);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const kickoff = setTimeout(() => {
      setHasNews(false);
      void load();
    }, 0);
    const timer = setInterval(() => void load(true), POLL_MS);
    return () => {
      clearTimeout(kickoff);
      clearInterval(timer);
    };
  }, [open, load]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/support/message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      const data = (await res.json().catch(() => null)) as
        | { ok: true; message: Message }
        | { ok: false; error: string }
        | null;
      if (res.status === 401) {
        setNeedLogin(true);
        return;
      }
      if (!data?.ok) {
        setError(data && "error" in data ? data.error : "Pesan gagal dikirim.");
        return;
      }
      setDraft("");
      setMessages((prev) => [...prev, data.message]);
    } catch {
      setError("Koneksi gagal. Pesan belum terkirim.");
    } finally {
      setSending(false);
    }
  }

  if (hidden) return null;

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3 sm:bottom-6 sm:right-6">
      {open ? (
        <section
          role="dialog"
          aria-label="Chat bantuan Kamecos"
          className="flex h-[min(30rem,70vh)] w-[min(22rem,calc(100vw-2.5rem))] flex-col overflow-hidden rounded-xl border bg-card text-card-foreground shadow-xl"
        >
          <header className="flex items-center justify-between border-b px-4 py-3">
            <div>
              <p className="text-sm font-semibold">Bantuan Kamecos</p>
              <p className="text-xs text-muted-foreground">Dibalas admin lewat dashboard</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Tutup chat"
              className="rounded p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              ✕
            </button>
          </header>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
            {needLogin ? (
              <p className="text-sm text-muted-foreground">
                Masuk dulu untuk mengirim pesan. Setelah masuk, riwayat chat tersimpan di sini.
              </p>
            ) : loading && messages.length === 0 ? (
              <p className="text-sm text-muted-foreground">Memuat chat…</p>
            ) : messages.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Tulis pertanyaanmu. Admin akan membalas di halaman ini.
              </p>
            ) : (
              messages.map((message) => (
                <div
                  key={message.id}
                  className={
                    message.senderRole === "user"
                      ? "ml-auto max-w-[85%] rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground"
                      : "mr-auto max-w-[85%] rounded-lg bg-muted px-3 py-2 text-sm text-foreground"
                  }
                >
                  <p className="whitespace-pre-line break-words">{message.body}</p>
                  <p className="mt-1 text-[10px] opacity-70">
                    {message.senderRole === "admin" ? "Admin · " : ""}
                    {timeLabel(message.createdAt)}
                  </p>
                </div>
              ))
            )}
          </div>

          {error ? (
            <p role="alert" className="border-t px-4 py-2 text-xs text-destructive">
              {error}
            </p>
          ) : null}

          <form onSubmit={send} className="flex items-end gap-2 border-t px-3 py-3">
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={needLogin ? "Masuk untuk chat" : "Tulis pesan…"}
              disabled={needLogin || sending}
              rows={2}
              maxLength={2000}
              className="min-h-11 flex-1 resize-none rounded-md border bg-background px-3 py-2 text-sm outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={needLogin || sending || !draft.trim()}
              className="min-h-11 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-50"
            >
              Kirim
            </button>
          </form>
        </section>
      ) : null}

      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label={open ? "Tutup chat bantuan" : "Buka chat bantuan"}
        className="relative flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12a8 8 0 0 1-8 8H7l-4 3V12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8Z" />
        </svg>
        {hasNews && !open ? (
          <span className="absolute right-1 top-1 size-3 rounded-full border-2 border-primary bg-destructive" />
        ) : null}
      </button>
    </div>
  );
}
