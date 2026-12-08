import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { AlertTriangle, ArrowLeft, Sparkles, Wallet } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAuth } from "@/lib/auth/guards";
import { formatRupiah } from "@/lib/booking-shared";
import { getActiveCreditPackages, getPendingTopups, createCreditTopup } from "../topup-actions";
import { getUserCreditBalance } from "../actions";
import { isPaymentExpired, paymentExpiresAt } from "@/lib/payment/expiry";

export const metadata: Metadata = {
  title: "Top Up Kredit | Cosplay Lab",
  description: "Isi saldo kredit Cosplay Lab dan bayar lewat QRIS dinamis.",
};

export const dynamic = "force-dynamic";

async function TopupContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await connection();
  const user = await requireAuth();
  void user;
  const sp = await searchParams;

  const [packages, balance, pending] = await Promise.all([
    getActiveCreditPackages(),
    getUserCreditBalance().then((r) => r.balance).catch(() => 0),
    getPendingTopups().catch(() => []),
  ]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/cosplay-lab">
            <ArrowLeft className="mr-1 size-4" /> Kembali ke Cosplay Lab
          </Link>
        </Button>
        <div className="rounded-full border px-4 py-2 text-sm">
          Saldo: <span className="font-semibold">{balance.toLocaleString("id-ID")} kredit</span>
        </div>
      </div>

      <div className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
          <Wallet className="size-7 text-primary" /> Top Up Kredit
        </h1>
        <p className="text-muted-foreground">
          Pilih paket kredit, bayar lewat QRIS dinamis, lalu konfirmasi pembayaran. Harga generate sekarang Rp 2.000–Rp 5.000 per gambar.
        </p>
        {sp.error ? (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>{sp.error}</span>
          </div>
        ) : null}
      </div>

      {pending.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Topup menunggu pembayaran</CardTitle>
            <CardDescription>Selesaikan pembayaran yang belum dikonfirmasi.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {pending.map((t) => {
              // Status HANYA dari DB: klaim tercatat, tapi belum lunas.
              const expired = !t.claimed_at && isPaymentExpired(paymentExpiresAt(t.created_at));
              return (
                <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm">
                  <div>
                    <p className="font-medium">{formatRupiah(t.amount_rupiah)} · {t.credit_amount.toLocaleString("id-ID")} kredit</p>
                    <p className="text-xs text-muted-foreground font-mono">{t.reference}</p>
                  </div>
                  {t.claimed_at ? (
                    <Badge variant="secondary">Menunggu verifikasi</Badge>
                  ) : expired ? (
                    <Badge variant="destructive">Kadaluarsa</Badge>
                  ) : (
                    <Button size="sm" asChild>
                      <Link href={`/cosplay-lab/topup/${t.id}`}>Lanjut bayar</Link>
                    </Button>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {packages.map((pkg) => {
          const totalCredit = pkg.credit_amount + (pkg.bonus_credit ?? 0);
          const popular = Boolean((pkg.metadata as { popular?: boolean } | null)?.popular);
          const bestValue = Boolean((pkg.metadata as { best_value?: boolean } | null)?.best_value);
          return (
            <Card key={pkg.id} className={popular ? "border-primary/50" : undefined}>
              <CardHeader className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-lg">{pkg.name}</CardTitle>
                  {popular ? <Badge>Populer</Badge> : bestValue ? <Badge variant="secondary">Hemat</Badge> : null}
                </div>
                <CardDescription>{pkg.description}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <p className="text-2xl font-bold">{formatRupiah(pkg.price_rupiah)}</p>
                  <p className="text-sm text-muted-foreground">
                    {totalCredit.toLocaleString("id-ID")} kredit
                    {pkg.bonus_credit > 0 ? (
                      <span className="text-green-600"> (termasuk bonus {pkg.bonus_credit.toLocaleString("id-ID")})</span>
                    ) : null}
                  </p>
                </div>
                <form
                  action={async () => {
                    "use server";
                    const { topupId } = await createCreditTopup(pkg.id);
                    redirect(`/cosplay-lab/topup/${topupId}`);
                  }}
                >
                  <Button type="submit" className="w-full" variant={popular ? "default" : "outline"}>
                    <Sparkles className="mr-2 size-4" /> Pilih paket
                  </Button>
                </form>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <p className="text-xs text-muted-foreground">
        Pembayaran menggunakan QRIS dinamis. Setelah transfer berhasil, tekan tombol
        konfirmasi pembayaran. Kredit ditambahkan ke saldo setelah admin memverifikasi
        pembayaran Anda.
      </p>
    </div>
  );
}

export default function TopupPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return <TopupContent searchParams={searchParams} />;
}
