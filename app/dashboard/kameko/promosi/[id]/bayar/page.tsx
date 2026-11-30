import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, BadgeCheck, CheckCircle2, Clock, Crown, QrCode } from "lucide-react";

import { PaymentCountdown } from "@/components/payment/payment-countdown";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { getAuthProfile } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { getQrisMerchantLabel, isQrisConfigured } from "@/lib/payment/qris";
import { isPaymentExpired, paymentExpiresAt } from "@/lib/payment/expiry";
import { QrisPayment } from "@/components/payment/qris-payment";
import { formatRupiah } from "@/lib/booking-shared";
import { confirmPromotionPayment } from "@/app/dashboard/kameko/actions";

export const metadata: Metadata = {
  title: "Pembayaran Promosi | Kamecos",
  description: "Selesaikan pembayaran paket promosi via QRIS dinamis.",
};

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
};

async function getPurchase(id: string, viewerId: string) {
  // id dari route adalah nomor urut (bigserial), bukan UUID.
  const numeric = Number(id);
  if (!Number.isInteger(numeric) || numeric <= 0) return null;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("promotion_purchases")
    .select(
      "id, kameko_id, plan_id, duration_days, price_cents, status, payment_method, payment_ref, started_at, ended_at, created_at, promotion_plans(name)"
    )
    .eq("id", numeric)
    .maybeSingle();

  if (error || !data) return null;
  if (data.kameko_id !== viewerId) return null;
  return data;
}

async function PromotionBayarContent({ params, searchParams }: PageProps) {
  await connection();
  const { id } = await params;
  const { error: actionError } = await searchParams;
  const viewer = await getAuthProfile();
  if (!viewer) redirect(`/login?next=${encodeURIComponent(`/dashboard/kameko/promosi/${id}/bayar`)}`);

  const purchase = await getPurchase(id, viewer.id);
  if (!purchase) notFound();

  const planRel = purchase.promotion_plans as { name: string } | { name: string }[] | null;
  const planName = Array.isArray(planRel) ? planRel[0]?.name : planRel?.name;
  const amount = Math.round(Number(purchase.price_cents ?? 0) / 100);
  // Referensi unik per transaksi promosi, ditanam di QR (Tag 62-01).
  const reference = `KMP-${String(purchase.id).padStart(6, "0")}`;
  const qrisEnabled = isQrisConfigured();
  const qrisMerchantLabel = getQrisMerchantLabel();
  const paid = purchase.status === "paid";
  // Sudah dikonfirmasi kameko (ada kode referensi) namun belum diaktifkan admin.
  const claimed = !paid && Boolean(purchase.payment_ref);
  
  // Batas bayar 5 menit sejak pembelian dibuat.
  const expiresAt = paymentExpiresAt(purchase.created_at);
  // Halaman dibuka kembali setelah lewat 5 menit → kembali ke dashboard,
  // pembayaran yang sudah kadaluarsa tidak bisa dilanjutkan.
  if (!paid && isPaymentExpired(expiresAt)) {
    redirect("/dashboard/kameko?tab=promosi");
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/dashboard/kameko?tab=promosi">
            <ArrowLeft className="mr-1 size-4" /> Kembali ke dashboard
          </Link>
        </Button>
        <Badge variant={paid ? "default" : "secondary"}>
          {paid ? "Aktif" : claimed ? "Menunggu verifikasi admin" : "Menunggu pembayaran"}
        </Badge>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl">
              <Crown className="size-5" /> Pembayaran Promosi
            </CardTitle>
            <CardDescription>
              {paid
                ? "Pembayaran terverifikasi. Promosi Anda sedang aktif."
                : claimed
                  ? "Pembayaran sudah Anda konfirmasi. Admin akan memverifikasi dan mengaktifkan promosi."
                  : qrisEnabled
                    ? "Scan QRIS static di bawah, input nominal manual di aplikasi, lalu tekan konfirmasi setelah transfer berhasil. Promosi diaktifkan setelah admin memverifikasi."
                    : "QRIS belum dikonfigurasi. Hubungi admin untuk menyelesaikan pembayaran."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {actionError ? (
              <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
                {actionError}
              </div>
            ) : null}
            <div className="rounded-lg border bg-muted/30 p-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">
                    {planName ?? "Paket promosi"} · {purchase.duration_days} hari
                  </p>
                  <p className="mt-1 text-2xl font-semibold">{formatRupiah(amount)}</p>
                </div>
                {paid ? (
                  <div className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-sm font-medium text-emerald-700">
                    <CheckCircle2 className="size-4" /> Terbayar
                  </div>
                ) : claimed ? (
                  <div className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-sm font-medium text-amber-700">
                    <Clock className="size-4" /> Menunggu verifikasi
                  </div>
                ) : (
                  <>
                    <div className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-sm font-medium text-slate-700">
                      <Clock className="size-4" /> Menunggu
                    </div>
                    <PaymentCountdown
                      expiresAt={expiresAt}
                      size="md"
                      redirectTo="/dashboard/kameko?tab=promosi"
                    />
                  </>
                )}
              </div>
            </div>

            {qrisEnabled && !paid && !claimed ? (
              <QrisPayment
                amount={amount}
                reference={reference}
                merchantLabel={qrisMerchantLabel}
                transactionType="promosi"
              />
            ) : null}

            {!paid && !claimed ? (
              <form action={confirmPromotionPayment} className="space-y-2">
                <input type="hidden" name="purchaseId" value={String(purchase.id)} />
                <Button type="submit" className="w-full py-3">
                  <BadgeCheck className="mr-2 size-4" /> Saya sudah bayar
                </Button>
                <p className="text-center text-xs text-muted-foreground">
                  Tekan setelah transfer berhasil. Admin akan memverifikasi dan mengaktifkan promosi.
                </p>
              </form>
            ) : claimed ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                <p className="flex items-start gap-2">
                  <Clock className="mt-0.5 size-4 shrink-0" />
                  <span>
                    Pembayaran Anda sudah dikonfirmasi dengan kode{" "}
                    <span className="font-mono font-medium">{reference}</span>. Admin akan
                    memverifikasi transfer; setelah itu promosi otomatis aktif selama{" "}
                    {purchase.duration_days} hari.
                  </span>
                </p>
              </div>
            ) : (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
                Promosi aktif sampai{" "}
                <span className="font-medium">
                  {purchase.ended_at
                    ? new Date(purchase.ended_at).toLocaleDateString("id-ID", {
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                      })
                    : "-"}
                </span>
                .
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Rincian transaksi</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-start justify-between gap-4">
              <span className="text-muted-foreground">Kode transaksi</span>
              <span className="font-mono font-medium">{reference}</span>
            </div>
            <Separator />
            <div className="flex items-start justify-between gap-4">
              <span className="text-muted-foreground">Metode</span>
              <span className="font-medium">QRIS dinamis</span>
            </div>
            <Separator />
            <div className="flex items-start justify-between gap-4">
              <span className="text-muted-foreground">Dibuat</span>
              <span className="text-right">
                {new Date(purchase.created_at).toLocaleString("id-ID", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </span>
            </div>
            {purchase.started_at ? (
              <>
                <Separator />
                <div className="flex items-start justify-between gap-4">
                  <span className="text-muted-foreground">Mulai</span>
                  <span className="text-right">
                    {new Date(purchase.started_at).toLocaleDateString("id-ID", {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })}
                  </span>
                </div>
              </>
            ) : null}
            <div className="rounded-md bg-muted/40 p-3 text-xs text-muted-foreground">
              <p className="flex items-start gap-2">
                <QrCode className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  Nominal sudah dikunci di dalam QR. Jangan ubah nominal saat transfer agar
                  tercatat otomatis.
                </span>
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function PromotionBayarPage(props: PageProps) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl p-6 text-sm text-muted-foreground">Memuat pembayaran promosi...</div>}>
      <PromotionBayarContent {...props} />
    </Suspense>
  );
}
