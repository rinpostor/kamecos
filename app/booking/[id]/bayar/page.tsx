import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, BadgeCheck, Building2, CheckCircle2, Clock, ReceiptText, RefreshCw, Upload, Wallet } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { getAuthProfile } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getQrisMerchantLabel, isQrisConfigured } from "@/lib/payment/qris";
import { MAX_PAYMENT_PROOF_BYTES } from "@/lib/uploads/limits";
import { isMidtransConfigured } from "@/lib/payment/midtrans";
import { extendPaymentWindow, getFullPayment, isDummyPaid, isDummyRefunded, type PaymentRow } from "@/lib/payment/service";
import { QrisPayment } from "@/components/payment/qris-payment";
import { MidtransPayment } from "@/components/payment/midtrans-payment";
import { isPaymentExpired } from "@/lib/payment/expiry";
import {
  BOOKING_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  formatRupiah,
} from "@/lib/booking-shared";
import { PaymentCountdown } from "@/components/payment/payment-countdown";
import {
  adminMarkDummyRefund,
  adminVerifyPayment,
  claimManualPayment,
  requestDummyRefund,
  uploadPaymentProof,
} from "@/app/booking/payment-actions";

export const metadata: Metadata = {
  title: "Pembayaran Booking | Kamecos",
  description: "Instruksi dan konfirmasi pembayaran booking.",
};

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ proof?: string; proofError?: string }>;
};

async function getBooking(id: string, viewerId: string, viewerRole: string) {
  const db = viewerRole === "admin" ? createAdminClient() : await createClient();
  const { data } = await db
    .from("bookings")
    .select(
      "id, status, payment_status, total_amount, service_fee, kameko_payout, slot_date, start_time, end_time, package_id, cosplayer_id, kameko_id, brief, created_at"
    )
    .eq("id", id)
    .maybeSingle();

  if (!data) return null;
  const b = data as Record<string, unknown>;
  const isParticipant = b.cosplayer_id === viewerId || b.kameko_id === viewerId;
  if (viewerRole !== "admin" && !isParticipant) return null;
  return b;
}

async function getPayments(bookingId: string, viewerRole: string) {
  const db = viewerRole === "admin" ? createAdminClient() : await createClient();
  const { data } = await db
    .from("payments")
    .select("id, booking_id, payment_type, amount, status, gateway, gateway_ref, created_at, expires_at")
    .eq("booking_id", bookingId)
    .order("created_at", { ascending: false });
  return (data as PaymentRow[]) ?? [];
}

/**
 * Sudah ada klaim transfer dari pemilik booking? Best-effort: kolomnya baru
 * ditambahkan migrasi, jadi error diabaikan dan UI kembali ke status DB biasa.
 */
async function getPaymentClaim(
  bookingId: string,
): Promise<{ claimed: boolean; proofPath: string | null }> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("bookings")
      .select("payment_claimed_at, payment_proof_path")
      .eq("id", bookingId)
      .maybeSingle();
    if (error) return { claimed: false, proofPath: null };
    return {
      claimed: Boolean(data?.payment_claimed_at),
      proofPath: (data?.payment_proof_path as string | null) ?? null,
    };
  } catch {
    return { claimed: false, proofPath: null };
  }
}

async function BookingBayarContent({ params, searchParams }: PageProps) {
  await connection();
  const { id } = await params;
  const { proof, proofError } = await searchParams;
  const viewer = await getAuthProfile();
  if (!viewer) redirect(`/login?next=${encodeURIComponent(`/booking/${id}/bayar`)}`);

  const booking = await getBooking(id, viewer.id, viewer.role);
  if (!booking) notFound();

  const payments = await getPayments(id, viewer.role);
  const fullPayment = getFullPayment(payments);
  const paid = isDummyPaid(fullPayment);
  const refunded = isDummyRefunded(fullPayment);

  const amount = Number(booking.total_amount ?? 0);
  // Nominal pembayaran memakai baris payment (sumber kebenaran rekonsiliasi),
  // bukan nilai yang dikirim dari browser.
  const paymentAmount = Number(fullPayment?.amount ?? amount);
  // Referensi selalu menunjuk booking ini. Baris payment lama mungkin belum
  // punya gateway_ref, jadi dicadangkan dari id booking dengan format sama.
  const ref = fullPayment?.gateway_ref?.trim()
    ? String(fullPayment.gateway_ref).trim()
    : `KMC-${id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
  const qrisEnabled = isQrisConfigured();
  const qrisMerchantLabel = getQrisMerchantLabel();
  const status = String(booking.status ?? "-");
  const paymentStatus = String(booking.payment_status ?? "menunggu");
  // Status booking ikut dipertimbangkan, bukan hanya baris payments. Booking
  // lama bisa belum punya baris payments sehingga isDummyPaid() selalu false.
  const bookingSettled = paymentStatus === "dibayar" || paymentStatus === "dikembalikan";
  const paymentPending = !paid && !refunded && !bookingSettled;
  // Pembayaran yang sudah lewat jendela 5 menit tidak bisa dilanjutkan.
  // Kembalikan ke halaman detail booking (sumber halaman bayar ini).
  if (paymentPending && isPaymentExpired(fullPayment?.expires_at)) {
    // QRIS sudah kedaluwarsa: perpanjang sendiri 5 menit supaya booking tidak
    // menggantung tanpa jalur bayar (pengganti tombol "bayar ulang").
    await extendPaymentWindow(fullPayment?.id ?? "");
    redirect(`/booking/${id}/bayar`);
  }

  const isCosplayer = viewer.id === booking.cosplayer_id;
  const isAdmin = viewer.role === "admin";
  const { claimed, proofPath } = paymentPending
    ? await getPaymentClaim(id)
    : { claimed: false, proofPath: null };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" asChild>
          <Link href={`/booking/${id}`}>
            <ArrowLeft className="mr-1 size-4" /> Kembali ke detail
          </Link>
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{BOOKING_STATUS_LABEL[status] ?? status}</Badge>
          <Badge variant={paid ? "default" : "outline"}>
            {PAYMENT_STATUS_LABEL[paymentStatus] ?? paymentStatus}
          </Badge>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl">
              <Wallet className="size-5" /> Pembayaran Booking
            </CardTitle>
            <CardDescription>
              {qrisEnabled
                ? "Selesaikan pembayaran penuh di awal. Scan QRIS static di bawah, input nominal manual di aplikasi, lalu tekan konfirmasi setelah transfer berhasil."
                : "Selesaikan pembayaran penuh di awal. Hubungi admin untuk menyelesaikan pembayaran."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="rounded-lg border bg-muted/30 p-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">Total yang harus dibayar</p>
                  <p className="mt-1 text-2xl font-semibold">{formatRupiah(amount)}</p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  {paid ? (
                    <div className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-sm font-medium text-emerald-700">
                      <CheckCircle2 className="size-4" /> Terbayar
                    </div>
                  ) : refunded ? (
                    <div className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-sm font-medium text-amber-700">
                      <RefreshCw className="size-4" /> Direfund
                    </div>
                  ) : (
                    <>
                      <div className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-sm font-medium text-slate-700">
                        <Clock className="size-4" /> Menunggu
                      </div>
                      {fullPayment?.expires_at && (
                        <PaymentCountdown
                          expiresAt={fullPayment.expires_at}
                          size="md"
                          redirectTo={`/booking/${id}`}
                        />
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>

            {qrisEnabled && paymentPending ? (
              <QrisPayment
                amount={paymentAmount}
                reference={ref}
                merchantLabel={qrisMerchantLabel}
                transactionType="booking"
              />
            ) : null}

            {isMidtransConfigured() && paymentPending ? (
              <MidtransPayment bookingId={id} amount={paymentAmount} />
            ) : null}

            {isCosplayer && paymentPending ? (
              <form
                action={uploadPaymentProof}
                className="space-y-3 rounded-lg border border-dashed p-4"
              >
                <input type="hidden" name="bookingId" value={id} />
                <div>
                  <Label htmlFor="proof" className="font-medium">
                    Unggah bukti pembayaran
                  </Label>
                  <p className="mt-1 text-sm text-muted-foreground">
                    JPG, PNG, atau WebP, maksimum{" "}
                    {Math.round(MAX_PAYMENT_PROOF_BYTES / (1024 * 1024))} MB. Admin memakai bukti
                    ini untuk memverifikasi dana yang masuk.
                  </p>
                </div>
                <Input id="proof" name="proof" type="file" accept="image/png,image/jpeg,image/webp" required />
                {proof ? (
                  <p className="text-sm font-medium text-emerald-700" role="status">
                    Bukti pembayaran terkirim. Menunggu konfirmasi admin.
                  </p>
                ) : null}
                {proofError ? (
                  <p className="text-sm font-medium text-destructive" role="alert">
                    {proofError}
                  </p>
                ) : null}
                {proofPath ? (
                  <p className="text-sm text-muted-foreground">
                    Bukti terakhir sudah tersimpan. Unggah lagi untuk menggantinya.
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" variant="outline">
                    <Upload className="mr-2 size-4" /> Kirim bukti pembayaran
                  </Button>
                </div>
              </form>
            ) : null}

            {isCosplayer && paymentPending && !claimed ? (
              <form action={claimManualPayment} className="rounded-lg border border-dashed p-4">
                <input type="hidden" name="bookingId" value={id} />
                <p className="mb-3 text-sm text-muted-foreground">
                  Sudah transfer? Kirim klaim pembayaran. Admin akan memverifikasi dana yang masuk
                  sebelum status booking menjadi lunas.
                </p>
                <Button type="submit" variant="outline">
                  <CheckCircle2 className="mr-2 size-4" /> Saya sudah transfer, kirim klaim
                </Button>
              </form>
            ) : null}

            {isCosplayer && paymentPending && claimed ? (
              <div className="rounded-lg border border-dashed p-4 text-sm">
                <p className="font-medium">Klaim pembayaran terkirim</p>
                <p className="mt-1 text-muted-foreground">
                  Pembayaran sedang diverifikasi admin. Status booking diperbarui setelah dana
                  terkonfirmasi.
                </p>
              </div>
            ) : null}

            {isCosplayer && paid && !refunded ? (
              <form action={requestDummyRefund} className="rounded-lg border border-dashed p-4">
                <input type="hidden" name="bookingId" value={id} />
                <p className="mb-3 text-sm text-muted-foreground">
                  Butuh pembatalan? Kamu dapat mengajukan permintaan refund (simulasi).
                </p>
                <Button type="submit" variant="outline">
                  <RefreshCw className="mr-2 size-4" /> Ajukan refund
                </Button>
              </form>
            ) : null}

            {isAdmin && paymentPending ? (
              <form action={adminVerifyPayment} className="rounded-lg border border-dashed p-4">
                <input type="hidden" name="bookingId" value={id} />
                <p className="mb-3 text-sm text-muted-foreground">
                  Tindakan admin: verifikasi bahwa pembayaran telah diterima.
                  Setelah diverifikasi, status booking berubah menjadi
                  <strong>Dikonfirmasi</strong> dan kameko dapat menerima atau
                  menolak booking ini.
                </p>
                <Button type="submit" className="w-full sm:w-auto">
                  <BadgeCheck className="mr-2 size-4" /> Verifikasi Pembayaran
                </Button>
              </form>
            ) : null}

            {isAdmin && paid && !refunded ? (
              <form action={adminMarkDummyRefund} className="rounded-lg border border-dashed p-4">
                <input type="hidden" name="bookingId" value={id} />
                <p className="mb-3 text-sm text-muted-foreground">
                  Tindakan admin: tandai refund sebagai selesai diproses (dummy).
                </p>
                <Button type="submit" variant="secondary">
                  <RefreshCw className="mr-2 size-4" /> Proses refund (admin)
                </Button>
              </form>
            ) : null}

            {!isCosplayer && !isAdmin ? (
              <p className="text-sm text-muted-foreground">
                Halaman ini menampilkan status pembayaran booking. Aksi verifikasi
                pembayaran hanya tersedia untuk admin.
              </p>
            ) : null}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ReceiptText className="size-4" /> Ringkasan booking
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">ID booking</span>
                <span className="font-mono text-xs">{id}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Tanggal</span>
                <span className="font-medium">{String(booking.slot_date ?? "-")}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Waktu</span>
                <span className="font-medium">
                  {[booking.start_time, booking.end_time].filter(Boolean).join(" - ") || "-"}
                </span>
              </div>
              <Separator />
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Status booking</span>
                <span className="font-medium">{BOOKING_STATUS_LABEL[status] ?? status}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Status pembayaran</span>
                <span className="font-medium">
                  {PAYMENT_STATUS_LABEL[paymentStatus] ?? paymentStatus}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Building2 className="size-4" /> Catatan
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground space-y-2">
              <p>
                {qrisEnabled
                  ? "Pembayaran memakai QRIS static dari bank Kamecos. Nominal TIDAK terkunci di QR — Anda harus input manual di aplikasi e-wallet/banking. Verifikasi dilakukan oleh admin: setelah transfer berhasil, admin menekan tombol Verifikasi Pembayaran untuk mengonfirmasi."
                  : "Pembayaran menggunakan alur simulasi (dummy). Admin memverifikasi pembayaran melalui tombol Verifikasi Pembayaran, lalu status booking dan pembayaran akan diperbarui."}
              </p>
              <p>
                Dana ditahan (escrow) secara konsep hingga sesi selesai; integrasi gateway pembayaran
                sesungguhnya akan ditambahkan kemudian.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function BookingBayarPage({ params, searchParams }: PageProps) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl p-6 text-sm text-muted-foreground">Memuat pembayaran...</div>}>
      <BookingBayarContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
