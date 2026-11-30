import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, CheckCircle2, Clock, Wallet } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { QrisPayment } from "@/components/payment/qris-payment";
import { PaymentCountdown } from "@/components/payment/payment-countdown";
import { isPaymentExpired, paymentExpiresAt } from "@/lib/payment/expiry";
import { requireAuth } from "@/lib/auth/guards";
import { formatRupiah } from "@/lib/booking-shared";
import { getQrisMerchantLabel, isQrisConfigured } from "@/lib/payment/qris";
import { getCreditTopup, confirmCreditTopup } from "../../topup-actions";

export const metadata: Metadata = {
  title: "Bayar Topup Kredit | Cosplay Lab",
  description: "Bayar topup kredit Cosplay Lab dengan QRIS dinamis.",
};

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ id: string }>; searchParams: Promise<{ paid?: string }> };

async function TopupPayContent({ params, searchParams }: PageProps) {
  await connection();
  const user = await requireAuth();
  void user;
  const { id } = await params;
  const sp = await searchParams;
  const topup = await getCreditTopup(id);
  if (!topup) notFound();

  const paid = topup.status === "paid" || sp.paid === "1";

  // Batas bayar 5 menit sejak topup dibuat.
  const expiresAt = paymentExpiresAt(topup.created_at);
  // Topup yang sudah lewat 5 menit tidak bisa dibayar — kembali ke daftar paket.
  if (!paid && isPaymentExpired(expiresAt)) {
    redirect("/cosplay-lab/topup");
  }

  if (paid) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="ghost" size="sm" asChild>
            <Link href="/cosplay-lab">
              <ArrowLeft className="mr-1 size-4" /> Kembali ke Cosplay Lab
            </Link>
          </Button>
          <Badge className="gap-1 bg-emerald-600">
            <CheckCircle2 className="size-3.5" /> Berhasil
          </Badge>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-emerald-700">
              <CheckCircle2 className="size-5" /> Topup Berhasil
            </CardTitle>
            <CardDescription>Kredit sudah ditambahkan ke saldo Anda.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="rounded-lg border bg-emerald-50/50 p-4 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <span className="text-muted-foreground">Nominal bayar</span>
                <span className="font-semibold">{formatRupiah(topup.amount_rupiah)}</span>
              </div>
              <Separator />
              <div className="flex items-center justify-between gap-4">
                <span className="text-muted-foreground">Kredit diterima</span>
                <span className="font-semibold text-emerald-700">{topup.credit_amount.toLocaleString("id-ID")} kredit</span>
              </div>
              <Separator />
              <div className="flex items-center justify-between gap-4">
                <span className="text-muted-foreground">Kode transaksi</span>
                <span className="font-mono text-xs font-medium">{topup.reference}</span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <Link href="/cosplay-lab">Mulai Generate</Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href="/cosplay-lab/topup">Top Up Lagi</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const qrisEnabled = isQrisConfigured();
  const merchantLabel = getQrisMerchantLabel();

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/cosplay-lab/topup">
            <ArrowLeft className="mr-1 size-4" /> Kembali ke paket topup
          </Link>
        </Button>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="gap-1">
            <Clock className="size-3.5" /> Menunggu pembayaran
          </Badge>
          <PaymentCountdown
            expiresAt={expiresAt}
            size="sm"
            redirectTo="/cosplay-lab/topup"
          />
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Wallet className="size-5" /> Bayar Topup Kredit
          </CardTitle>
          <CardDescription>
            Scan QRIS static di bawah, input nominal manual di aplikasi, lalu konfirmasi setelah transfer berhasil. Kredit akan langsung masuk ke saldo Anda.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="rounded-lg border bg-muted/30 p-4 space-y-3 text-sm">
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">Nominal bayar</span>
              <span className="text-xl font-semibold">{formatRupiah(topup.amount_rupiah)}</span>
            </div>
            <Separator />
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">Kredit diterima</span>
              <span className="font-medium">{topup.credit_amount.toLocaleString("id-ID")} kredit</span>
            </div>
            <Separator />
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">Kode transaksi</span>
              <span className="font-mono text-xs font-medium">{topup.reference}</span>
            </div>
          </div>

          {qrisEnabled ? (
            <QrisPayment
              amount={topup.amount_rupiah}
              reference={topup.reference}
              merchantLabel={merchantLabel}
              transactionType="topup"
            />
          ) : (
            <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
              QRIS belum dikonfigurasi. Isi <code>QRIS_STATIC_PAYLOAD</code> di environment agar QR dinamis dapat dibuat.
            </div>
          )}

          <form action={confirmCreditTopup} className="rounded-lg border border-dashed p-4 space-y-3">
            <input type="hidden" name="topupId" value={topup.id} />
            <p className="text-sm text-muted-foreground">
              Sudah transfer lewat QRIS? Tekan tombol di bawah untuk menambahkan kredit ke akun Anda.
            </p>
            <Button type="submit" className="w-full sm:w-auto">
              <CheckCircle2 className="mr-2 size-4" /> Saya sudah bayar, tambahkan kredit
            </Button>
          </form>

          <p className="text-xs text-muted-foreground">
            Nominal QRIS TIDAK terkunci (static QRIS). Input manual {formatRupiah(topup.amount_rupiah)} di aplikasi. Simpan kode transaksi untuk referensi. Jika pembayaran sudah dikonfirmasi, halaman ini akan menampilkan status berhasil.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

export default function TopupPayPage({ params, searchParams }: PageProps) {
  return <TopupPayContent params={params} searchParams={searchParams} />;
}
