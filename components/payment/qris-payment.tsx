import { AlertTriangle, QrCode, Smartphone, FileText, HelpCircle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { formatRupiah } from "@/lib/booking-shared";
import { getQrisStaticPayload } from "@/lib/payment/qris";
import { renderQrSvg } from "@qris-dinamis/core";

type QrisPaymentProps = {
  /** Nominal dalam rupiah. Nilainya selalu berasal dari server. */
  amount: number;
  /** Referensi transaksi, mis. KMC-XXXX-XXXX. */
  reference?: string | null;
  /** Nama merchant untuk tampilan. */
  merchantLabel?: string | null;
  /** Jenis transaksi untuk tutorial. */
  transactionType?: "booking" | "promosi" | "topup";
};

/**
 * Blok QRIS STATIS untuk halaman pembayaran.
 *
 * Render sepenuhnya di server: payload QRIS statis dari environment,
 * lalu SVG-nya dikirim sebagai markup. Tidak ada konversi dinamis.
 * Nominal TIDAK terkunci di dalam QR (karena static) — user harus
 * input manual di aplikasi e-wallet/banking.
 */
export async function QrisPayment({
  amount,
  reference,
  merchantLabel,
  transactionType = "booking",
}: QrisPaymentProps) {
  const staticPayload = getQrisStaticPayload();

  if (!staticPayload) {
    return (
      <div className="rounded-lg border border-dashed p-4 text-sm">
        <div className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <div className="space-y-1">
            <p className="font-medium">QRIS belum dikonfigurasi</p>
            <p className="text-muted-foreground">
              Isi <code className="px-1 bg-muted rounded">QRIS_STATIC_PAYLOAD</code> di environment.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Render static QRIS as SVG
  let svg: string;
  try {
    svg = await renderQrSvg(staticPayload, { width: 320, margin: 2 });
  } catch {
    svg = "";
  }

  const merchantName = merchantLabel ?? "Kamecos";

  return (
    <div className="space-y-4">
      {/* QRIS Static Card */}
      <Card className="border-primary/20 bg-primary/5">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-medium">
              <QrCode className="size-4" /> QRIS Static — {merchantName}
            </h3>
            <Badge variant="secondary">Static QRIS</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* QR Code */}
          <div className="flex flex-col items-center gap-4 rounded-lg border p-4 sm:flex-row sm:items-start">
            <div
              className="shrink-0 rounded-md border border-border bg-white p-2 qris-plate"
              dangerouslySetInnerHTML={{ __html: svg }}
              aria-label={`QRIS Static untuk pembayaran ${formatRupiah(amount)}`}
              role="img"
              data-qris-payload={staticPayload}
              data-qris-amount={amount}
            />
            <div className="w-full space-y-3 text-sm sm:flex-1">
              <div className="flex items-start justify-between gap-4">
                <span className="text-muted-foreground">Nominal yang harus dibayar</span>
                <span className="text-right font-semibold text-xl">{formatRupiah(amount)}</span>
              </div>
              <Separator />
              <div className="flex items-start justify-between gap-4">
                <span className="text-muted-foreground">Merchant</span>
                <span className="text-right font-medium">{merchantName}</span>
              </div>
              {reference ? (
                <>
                  <Separator />
                  <div className="flex items-start justify-between gap-4">
                    <span className="text-muted-foreground">Kode transaksi</span>
                    <span className="font-mono text-xs font-medium bg-muted px-2 py-1 rounded">{reference}</span>
                  </div>
                </>
              ) : null}
            </div>
          </div>

          {/* Tutorial Bayar */}
          <PaymentTutorial
            amount={amount}
            reference={reference}
            transactionType={transactionType}
          />
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        Verifikasi pembayaran dilakukan manual. Setelah transfer berhasil, tekan tombol
        konfirmasi di bawah agar status transaksi diperbarui.
      </p>
    </div>
  );
}

/**
 * Tutorial singkat cara bayar QRIS static + catat kode transaksi
 */
function PaymentTutorial({
  amount,
  reference,
  transactionType,
}: {
  amount: number;
  reference?: string | null;
  transactionType: "booking" | "promosi" | "topup";
}) {
  const typeLabels = {
    booking: "Booking Ses Foto",
    promosi: "Promosi Portofolio/Paket",
    topup: "Topup Kredit Cosplay Lab",
  };

  const typeIcons = {
    booking: "📸",
    promosi: "✨",
    topup: "🎨",
  };

  return (
    <div className="rounded-lg border border-primary/20 bg-primary/5 p-4">
      <div className="flex items-start gap-2 mb-3">
        <HelpCircle className="mt-0.5 size-4 shrink-0 text-primary" />
        <div>
          <p className="font-medium text-primary">Cara Bayar & Catat Kode Transaksi</p>
          <p className="text-xs text-muted-foreground">
            QRIS ini <strong>STATIC</strong> — nominal TIDAK terkunci di QR. Anda harus input manual.
          </p>
        </div>
      </div>

      <div className="space-y-2 text-sm">
        <div className="flex items-start gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">1</span>
          <span>Buka aplikasi e-wallet/banking (GoPay, DANA, ShopeePay, OVO, Mobile Banking, dll)</span>
        </div>
        <div className="flex items-start gap-2 ml-6">
          <span className="text-muted-foreground">→ Pilih menu <strong>Bayar QRIS / Scan QR</strong></span>
        </div>

        <div className="flex items-start gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">2</span>
          <span>Scan QR code di atas dengan kamera aplikasi</span>
        </div>

        <div className="flex items-start gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">3</span>
          <span>
            <strong>PENTING:</strong> Aplikasi akan minta input nominal. Ketik manual: <strong>{formatRupiah(amount)}</strong>
          </span>
        </div>
        <div className="flex items-start gap-2 ml-6">
          <span className="text-destructive text-xs">⚠ Jangan biarkan nominal 0 atau kosong — transaksi akan gagal/salah</span>
        </div>

        <div className="flex items-start gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">4</span>
          <span>Konfirmasi & bayar di aplikasi Anda</span>
        </div>

        <div className="flex items-start gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">5</span>
          <span>
            <strong>WAJIB:</strong> Simpan/catat <strong>Kode Transaksi: {reference ?? "-"}</strong> untuk konfirmasi ke Kamecos
          </span>
        </div>
        <div className="flex items-start gap-2 ml-6">
          <span className="text-primary text-xs">📋 Salin kode di atas → paste ke catatan/WA agar tidak lupa</span>
        </div>

        <div className="flex items-start gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">6</span>
          <span>Kembali ke halaman ini → tekan tombol <strong>"Saya sudah bayar / Konfirmasi"</strong> di bawah</span>
        </div>
      </div>

      <div className="mt-3 p-3 rounded-md bg-muted/50 text-xs text-muted-foreground">
        <p className="flex items-start gap-1">
          <FileText className="size-3.5 shrink-0" />
          <span>
            <strong>Jenis:</strong> {typeLabels[transactionType] ?? "Transaksi"} · 
            {reference && `Kode: ${reference}`}
          </span>
        </p>
      </div>
    </div>
  );
}

/* Import Card components for QrisPayment */
// import { Card, CardContent, CardHeader } from "@/components/ui/card";