import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { CheckCircle2 } from "lucide-react";

import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";




export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return { title: `Booking ${id} | Kamecos`, description: "Detail booking" };
}

export default async function BookingDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  await connection();
  const { id } = await params;
  const sp = await searchParams;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let booking: Record<string, unknown> | null = null;
  if (user) {
    const { data } = await supabase
      .from("bookings")
      .select(
        "id, status, payment_status, cosplayer_id, kameko_id, slot_date, start_time, end_time, brief, total_amount, service_fee, kameko_payout, created_at, kameko:profiles!bookings_kameko_id_fkey(full_name), package:packages(name)",
      )
      .eq("id", id)
      .maybeSingle();
    booking = (data as Record<string, unknown> | null) ?? null;
  }

  if (!booking) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-10">
        <Card>
          <CardHeader className="text-center">
            <div className="mx-auto mb-2 flex size-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40">
              <CheckCircle2 className="size-8" />
            </div>
            <CardTitle>Booking dibuat</CardTitle>
            <p className="text-sm text-muted-foreground">
              ID booking: <code className="rounded bg-muted px-1">{id}</code>
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            {sp.created ? (
              <p className="text-center text-sm text-muted-foreground">
                Booking berhasil disimpan. Status awal:{" "}
                <strong>Menunggu konfirmasi</strong>.
              </p>
            ) : (
              <p className="text-center text-sm text-muted-foreground">
                Detail booking tidak dapat dimuat (mungkin belum login atau bukan pemilik booking).
              </p>
            )}
            <div className="flex justify-center gap-3">
              <Button asChild>
                <Link href="/kameko">Cari fotografer lain</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/dashboard">Dashboard</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const kamekoName =
    (booking.kameko as { full_name?: string } | null)?.full_name ?? "Fotografer";
  const pkg = booking.package as { name?: string | null } | null;
  const packageName = pkg?.name ?? "Paket";
  const rupiah = (n: unknown) => "Rp " + Number(n ?? 0).toLocaleString("id-ID");

  const isParticipant =
    user && (booking.cosplayer_id === user.id || booking.kameko_id === user.id);
  const isPaid = booking.payment_status === "dibayar";

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle>Detail booking</CardTitle>
          <p className="text-sm text-muted-foreground">ID: {String(booking.id)}</p>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div className="rounded-lg border bg-muted/30 p-4">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Fotografer</span>
              <span className="font-medium">{kamekoName}</span>
            </div>
            <div className="mt-1 flex justify-between">
              <span className="text-muted-foreground">Paket</span>
              <span className="font-medium">{packageName}</span>
            </div>
            <div className="mt-1 flex justify-between">
              <span className="text-muted-foreground">Tanggal</span>
              <span className="font-medium">{String(booking.slot_date)}</span>
            </div>
            <div className="mt-1 flex justify-between">
              <span className="text-muted-foreground">Waktu</span>
              <span className="font-medium">
                {String(booking.start_time ?? "-")} –{" "}
                {String(booking.end_time ?? "-")}
              </span>
            </div>
            <div className="mt-1 flex justify-between">
              <span className="text-muted-foreground">Status</span>
              <span className="font-medium">{String(booking.status)}</span>
            </div>
            <div className="mt-3 flex justify-between border-t pt-3 font-semibold">
              <span>Total</span>
              <span>{rupiah(booking.total_amount)}</span>
            </div>
            {booking.brief ? (
              <div className="mt-3 border-t pt-3">
                <p className="text-xs text-muted-foreground">Catatan awal</p>
                <p className="mt-1 whitespace-pre-wrap">{String(booking.brief)}</p>
              </div>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {user && isParticipant && (
        <div className="mt-6">
          {!isPaid ? (
            <Card className="mb-4">
              <CardHeader>
                <CardTitle>Obrolan</CardTitle>
              </CardHeader>
              <CardContent className="p-6 text-center text-sm">
                <p className="mb-2">Chat terbuka setelah pembayaran lunas.</p>
                <p className="text-muted-foreground">
                  Selesaikan pembayaran booking ini terlebih dahulu agar bisa
                  berobrol dengan pasangan booking.
                </p>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Obrolan</CardTitle>
              </CardHeader>
              <CardContent className="p-6 text-center text-sm">
                <p className="mb-2">Pembayaran lunas, obrolan terbuka.</p>
                <Link
                  href={`/booking/${String(booking.id)}/chat`}
                  className="text-primary underline-offset-4 hover:underline"
                >
                  Buka Obrolan
                </Link>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
