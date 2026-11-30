import type { Metadata } from "next";
import { connection } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/auth/guards";
import { getChatMessages, getChatThreadForBooking } from "@/lib/chat/queries";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChatPanel } from "@/components/chat/chat-panel";


export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `Chat Booking ${id} | Kamecos`,
    description: "Obrolan booking",
  };
}

export default async function ChatPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id: bookingId } = await params;

  const profile = await requireAuth();

  const supabase = await createClient();

  // Ambil booking dengan payment_status (gate pembayaran) dan nama peserta
  const { data: booking, error: bErr } = await supabase
    .from("bookings")
    .select(
      "id, payment_status, cosplayer_id, kameko_id, slot_date, start_time, end_time, kameko:profiles!bookings_kameko_id_fkey(full_name), cosplayer:profiles!bookings_cosplayer_id_fkey(full_name)"
    )
    .eq("id", bookingId)
    .single();

  if (bErr || !booking) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-10">
        <Card>
          <CardContent className="p-6 text-center">
            <p className="text-sm text-muted-foreground">
              Booking tidak ditemukan.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const isParticipant =
    booking.cosplayer_id === profile.id || booking.kameko_id === profile.id;
  const isPaid = booking.payment_status === "dibayar";

  let thread = null;
  let messages: Awaited<ReturnType<typeof getChatMessages>> = [];

  if (isPaid && isParticipant) {
    thread = await getChatThreadForBooking(bookingId);
    if (thread) {
      messages = await getChatMessages(thread.id);
    }
  }

  const isCosplayer = booking.cosplayer_id === profile.id;
  const partnerProfile = isCosplayer ? booking.kameko : booking.cosplayer;
  const partnerName =
    (partnerProfile as { full_name?: string } | null)?.full_name ??
    (isCosplayer ? "Fotografer" : "Cosplayer");

  if (!isPaid || !isParticipant) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-10">
        <Card>
          <CardHeader>
            <CardTitle>Obrolan</CardTitle>
          </CardHeader>
          <CardContent className="p-6 text-center text-sm">
            <p className="mb-2">Chat terbuka setelah pembayaran lunas.</p>
            <p className="text-muted-foreground">
              Selesaikan pembayaran booking ini terlebih dahulu agar bisa
              berobrol dengan {partnerName}.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle>Obrolan Booking</CardTitle>
          <p className="text-sm text-muted-foreground">
            Booking {bookingId} · {String(booking.slot_date)} ·{" "}
            {String(booking.start_time ?? "-")} –
            {String(booking.end_time ?? "-")}
          </p>
        </CardHeader>
        <CardContent>
          <ChatPanel
            bookingId={bookingId}
            threadId={thread?.id ?? null}
            messages={messages}
            myId={profile.id}
            myName={profile.full_name ?? null}
            partnerName={partnerName}
            isPaid={isPaid}
            isParticipant={isParticipant}
          />
        </CardContent>
      </Card>
    </div>
  );
}
