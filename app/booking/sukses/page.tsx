import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { CheckCircle2 } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";




export const metadata: Metadata = {
  title: "Booking berhasil | Kamecos",
  description: "Konfirmasi booking",
};

type Search = {
  demo?: string;
  kameko?: string;
  paket?: string;
  total?: string;
  tanggal?: string;
  mulai?: string;
  selesai?: string;
  brief?: string;
  bayar?: string;
};

export default async function BookingSuccessPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  await connection();
  const sp = await searchParams;
  const demo = sp.demo === "1";
  const total = Number(sp.total ?? 0);

  const rupiah = (n: number) =>
    "Rp " + (Number.isFinite(n) ? n : 0).toLocaleString("id-ID");

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10">
      <Card>
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex size-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40">
            <CheckCircle2 className="size-8" />
          </div>
          <CardTitle>Booking berhasil dibuat</CardTitle>
          <p className="text-sm text-muted-foreground">
            {demo
              ? "Mode demo: booking disimulasikan (tidak disimpan ke database)."
              : "Booking tersimpan. Status awal: Menunggu konfirmasi."}
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-lg border bg-muted/30 p-4 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Fotografer</span>
              <span className="font-medium">{sp.kameko ?? "-"}</span>
            </div>
            <div className="mt-1 flex justify-between">
              <span className="text-muted-foreground">Paket</span>
              <span className="font-medium">{sp.paket ?? "-"}</span>
            </div>
            <div className="mt-1 flex justify-between">
              <span className="text-muted-foreground">Tanggal</span>
              <span className="font-medium">{sp.tanggal ?? "-"}</span>
            </div>
            <div className="mt-1 flex justify-between">
              <span className="text-muted-foreground">Waktu</span>
              <span className="font-medium">
                {sp.mulai || "-"} – {sp.selesai || "-"}
              </span>
            </div>
            <div className="mt-1 flex justify-between">
              <span className="text-muted-foreground">Metode bayar</span>
              <span className="font-medium">
                {sp.bayar === "transfer" ? "Transfer bank" : "QRIS"}
              </span>
            </div>
            <div className="mt-3 flex justify-between border-t pt-3 font-semibold">
              <span>Total dibayar</span>
              <span>{rupiah(total)}</span>
            </div>
            {sp.brief && (
              <div className="mt-3 border-t pt-3">
                <p className="text-xs text-muted-foreground">Catatan awal</p>
                <p className="mt-1 whitespace-pre-wrap text-sm">{sp.brief}</p>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Button asChild className="flex-1">
              <Link href="/kameko">Cari fotografer lain</Link>
            </Button>
            <Button asChild variant="outline" className="flex-1">
              <Link href="/">Kembali ke beranda</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
