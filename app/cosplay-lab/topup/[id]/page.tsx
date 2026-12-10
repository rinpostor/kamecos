import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, CheckCircle2, Clock, Hourglass, Wallet, XCircle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { QrisPayment } from "@/components/payment/qris-payment";
import { PaymentCountdown } from "@/components/payment/payment-countdown";
import { isPaymentExpired, paymentExpiresAt } from "@/lib/payment/expiry";
import { requireAuth } from "@/lib/auth/guards";
import { formatRupiah } from "@/lib/booking-shared";
import { createAdminClient } from "@/lib/supabase/admin";
import { getQrisMerchantLabel, isQrisConfigured } from "@/lib/payment/qris";
import { claimCreditTopup, getCreditTopup, adminApproveCreditTopup } from "../../topup-actions";

export const metadata: Metadata = {
  title: "Bayar Topup Kredit | Cosplay Lab",
  description: "Bayar topup kredit Cosplay Lab dengan QRIS dinamis.",
};

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ claim?: string }>;
};

async function TopupPayContent({ params }: PageProps) {
  await connection();
  const viewer = await requireAuth();
  const { id } = await params;
  const topup = await getCreditTopup(id);
  if (!topup) notFound();

  const isAdmin = viewer.role === "admin";

  // Status halaman HANYA dari DB. Query string tidak pernah dianggap bukti bayar.
  const paid = topup.status === "paid";
  const claimed = !paid && topup.claimed_at !== null;

  const expiresAt = topup.expires_at ?? paymentExpiresAt(topup.created_at);

  if (paid) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="ghost" size="sm" asChild>
            <Link href="/cosplay-lab">
              <ArrowLeft className="mr-1 size-4" /> Kembali ke Cosplay Lab
            </Link>
          </Button>
          <Badge className="gap-1">
            <CheckCircle2 className="size-3.5" /> Lunas
          </Badge>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className="size-5" /> Topup Berhasil
            </CardTitle>
            <CardDescription>Kredit sudah ditambahkan ke saldo Anda.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <span className="text-muted-foreground">Nominal bayar</span>
                <span className="font-semibold">{formatRupiah(topup.amount_rupiah)}</span>
              </div>
              <Separator />
              <div className="flex items-center justify-between gap-4">
                <span className="text-muted-foreground">Kredit diterima</span>
                <span className="font-semibold">{topup.credit_amount.toLocaleString("id-ID")} kredit</span>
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

  // Topup lewat jendela pembayaran: tandai kedaluwarsa di DB dan tampilkan
  // status itu apa adanya. Tidak dialihkan diam-diam supaya pengguna tahu
  // kenapa kreditnya belum masuk.
  if (topup.status !== "cancelled" && isPaymentExpired(expiresAt)) {
    if (topup.status === "pending") {
      const admin = createAdminClient();
      await admin
        .from("credit_topups")
        .update({ status: "expired" })
        .eq("id", topup.id)
        .eq("status", "pending");
    }

    return (
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="ghost" size="sm" asChild>
            <Link href="/cosplay-lab/topup">
              <ArrowLeft className="mr-1 size-4" /> Kembali ke paket topup
            </Link>
          </Button>
          <Badge variant="destructive" className="gap-1">
            <XCircle className="size-3.5" /> Kedaluwarsa
          </Badge>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <XCircle className="size-5" /> Topup Kedaluwarsa
            </CardTitle>
            <CardDescription>
              Batas waktu pembayaran sudah lewat, jadi kredit untuk kode{" "}
              <span className="font-mono">{topup.reference}</span> tidak dapat ditambahkan.
              Silakan buat topup baru.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg border bg-muted/30 p-4 text-sm">
              <div className="flex items-center justify-between gap-4">
                <span className="text-muted-foreground">Nominal</span>
                <span className="font-semibold">{formatRupiah(topup.amount_rupiah)}</span>
              </div>
            </div>
            <Button asChild>
              <Link href="/cosplay-lab/topup">Buat topup baru</Link>
            </Button>
            <p className="text-xs text-muted-foreground">
              Bila dana sudah terlanjur terkirim, hubungi admin dengan kode transaksi di atas.
            </p>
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
            {claimed ? (
              <>
                <Hourglass className="size-3.5" /> Menunggu verifikasi admin
              </>
            ) : (
              <>
                <Clock className="size-3.5" /> Menunggu pembayaran
              </>
            )}
          </Badge>
          {!claimed && (
            <PaymentCountdown
              expiresAt={expiresAt}
              size="sm"
              redirectTo="/cosplay-lab/topup"
            />
          )}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Wallet className="size-5" /> Bayar Topup Kredit
          </CardTitle>
          <CardDescription>
            Scan QRIS di bawah, input nominal manual di aplikasi, lalu kirim klaim. Kredit masuk setelah pembayaran
            diverifikasi admin.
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

          {claimed ? (
            <div className="rounded-lg border border-dashed p-4 space-y-2">
              <p className="text-sm font-medium">Klaim terkirim</p>
              <p className="text-sm text-muted-foreground">
                Pembayaran sedang diverifikasi admin. Kredit ditambahkan ke saldo setelah verifikasi selesai. Simpan kode
                transaksi {topup.reference} bila perlu konfirmasi.
              </p>
            </div>
          ) : (
            <form action={claimCreditTopup} className="rounded-lg border border-dashed p-4 space-y-3">
              <input type="hidden" name="topupId" value={topup.id} />
              <p className="text-sm text-muted-foreground">
                Sudah transfer lewat QRIS? Kirim klaim di bawah. Admin akan memverifikasi pembayaran sebelum kredit
                ditambahkan.
              </p>
              <Button type="submit" className="w-full sm:w-auto">
                <CheckCircle2 className="mr-2 size-4" /> Saya sudah bayar, kirim klaim
              </Button>
            </form>
          )}

          <p className="text-xs text-muted-foreground">
            Nominal QRIS TIDAK terkunci (static QRIS). Input manual {formatRupiah(topup.amount_rupiah)} di aplikasi. Simpan
            kode transaksi untuk referensi.
          </p>

          {isAdmin ? (
            <form action={adminApproveCreditTopup} className="rounded-lg border border-dashed p-4 space-y-3">
              <input type="hidden" name="topupId" value={topup.id} />
              <p className="text-sm text-muted-foreground">
                Tindakan admin: setelah memastikan dana masuk rekening merchant, verifikasi topup ini.
                Kredit ditambahkan ke saldo pengguna dan status menjadi lunas.
              </p>
              <Button type="submit" variant="secondary" className="w-full sm:w-auto">
                <CheckCircle2 className="mr-2 size-4" /> Verifikasi &amp; tambah kredit
              </Button>
            </form>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

export default function TopupPayPage({ params, searchParams }: PageProps) {
  return <TopupPayContent params={params} searchParams={searchParams} />;
}
