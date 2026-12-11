import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  type SupportThreadDetail,
  type SupportThreadSummary,
} from "@/lib/support/chat";
import { cn } from "@/lib/utils";

import { EmptyState, PanelHeading } from "@/app/admin/shared";

function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Kotak masuk bantuan. Daftar thread di kiri, percakapan terpilih di kanan.
 * Balasan dikirim lewat server action; pengguna melihatnya di bubble chat.
 */
export function SupportPanel({
  threads,
  detail,
  reply,
  setStatus,
}: {
  threads: SupportThreadSummary[];
  detail: SupportThreadDetail | null;
  reply: (formData: FormData) => Promise<void>;
  setStatus: (formData: FormData) => Promise<void>;
}) {
  if (threads.length === 0) {
    return (
      <>
        <PanelHeading
          title="Bantuan pengguna"
          description="Pesan dari bubble chat di situs akan muncul di sini."
        />
        <EmptyState
          title="Belum ada pesan"
          description="Pengguna yang mengirim chat lewat tombol bantuan akan tampil di daftar ini."
        />
      </>
    );
  }

  const waiting = threads.filter((thread) => thread.lastMessageRole === "user").length;

  return (
    <>
      <PanelHeading
        title="Bantuan pengguna"
        description={`${threads.length} percakapan, ${waiting} menunggu balasan admin. Klik percakapan untuk membalas.`}
      />

      <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
        <Card className="gap-0 py-0">
          <CardContent className="max-h-[28rem] overflow-y-auto p-0">
            <ul className="divide-y">
              {threads.map((thread) => {
                const active = detail?.id === thread.id;
                return (
                  <li key={thread.id}>
                    <Link
                      href={`/admin?tab=bantuan&thread=${thread.id}`}
                      aria-current={active ? "true" : undefined}
                      className={cn(
                        "flex flex-col gap-1 px-4 py-3 text-sm transition-colors hover:bg-accent",
                        active && "bg-accent",
                      )}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium">{thread.userName}</span>
                        {thread.lastMessageRole === "user" ? (
                          <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-semibold text-destructive">
                            Baru
                          </span>
                        ) : null}
                        {thread.status === "closed" ? (
                          <span className="rounded-full border px-2 py-0.5 text-[10px] text-muted-foreground">
                            Selesai
                          </span>
                        ) : null}
                      </span>
                      <span className="truncate text-xs text-muted-foreground">
                        {thread.userHandle ? `@${thread.userHandle} · ` : ""}
                        {formatTime(thread.lastMessageAt)}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>

        <Card className="gap-0 py-0">
          <CardContent className="flex max-h-[28rem] flex-col p-0">
            {detail ? (
              <>
                <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
                  <div>
                    <p className="font-medium">{detail.userName}</p>
                    <p className="text-xs text-muted-foreground">
                      {detail.userHandle ? `@${detail.userHandle} · ` : ""}
                      {detail.status === "closed" ? "Selesai" : "Terbuka"}
                    </p>
                  </div>
                  <form action={setStatus}>
                    <input type="hidden" name="threadId" value={detail.id} />
                    <input
                      type="hidden"
                      name="status"
                      value={detail.status === "closed" ? "open" : "closed"}
                    />
                    <Button type="submit" variant="outline" size="sm">
                      {detail.status === "closed" ? "Buka kembali" : "Tandai selesai"}
                    </Button>
                  </form>
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
                  {detail.messages.map((message) => (
                    <div
                      key={message.id}
                      className={
                        message.senderRole === "admin"
                          ? "ml-auto max-w-[85%] rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground"
                          : "mr-auto max-w-[85%] rounded-lg bg-muted px-3 py-2 text-sm"
                      }
                    >
                      <p className="whitespace-pre-line break-words">{message.body}</p>
                      <p className="mt-1 text-[10px] opacity-70">{formatTime(message.createdAt)}</p>
                    </div>
                  ))}
                </div>

                <form action={reply} className="space-y-2 border-t px-4 py-3">
                  <input type="hidden" name="threadId" value={detail.id} />
                  <Textarea
                    name="body"
                    required
                    maxLength={2000}
                    rows={2}
                    placeholder="Tulis balasan untuk pengguna…"
                  />
                  <div className="flex justify-end">
                    <Button type="submit" size="sm">
                      Kirim balasan
                    </Button>
                  </div>
                </form>
              </>
            ) : (
              <p className="px-4 py-8 text-sm text-muted-foreground">
                Pilih percakapan di kiri untuk melihat pesan dan membalas.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
