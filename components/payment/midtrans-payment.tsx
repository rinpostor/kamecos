"use client";

import { useActionState, useMemo } from "react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertTriangle } from "lucide-react";
import { formatRupiah } from "@/lib/booking-shared";
import { prepareMidtransCheckout, type MidtransCheckoutState } from "@/app/booking/payment-actions";
import {
  isMidtransConfiguredClient,
  getMidtransSnapJsUrlClient,
} from "@/lib/payment/midtrans-client";

type MidtransPaymentProps = {
  bookingId: string;
  amount: number;
  className?: string;
};

/** Snap script tag (loaded once). Dimensi diatur agar tidak mengganggu layout. */
function SnapLoader({ src }: { src: string }) {
  useMemo(() => {
    if (!src || document.querySelector(`script[src="${src}"]`)) return;
    const script = document.createElement("script");
    script.src = src;
    script.defer = true;
    document.body.appendChild(script);
    return () => {
      const el = document.querySelector(`script[src="${src}"]`);
      if (el) el.remove();
    };
  }, [src]);
  return null;
}

function PayButton({ disabled, token }: { disabled?: boolean; token?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      size="lg"
      className="w-full"
      disabled={disabled || pending || !token}
      onClick={() => {
        if (!token) return;
        // Midtrans Snap global object, tersedia setelah snap.js termuat (tidak ada type definition bawaan).
        const snap = (window as unknown as { snap?: { pay: (token: string) => void } }).snap;
        snap?.pay(token);
      }}
    >
      {pending ? "Memproses pembayaran..." : "Bayar dengan Midtrans"}
    </Button>
  );
}

export function MidtransPayment({ bookingId, amount, className }: MidtransPaymentProps) {
  const configured = isMidtransConfiguredClient();
  const snapUrl = useMemo(
    () => (configured ? getMidtransSnapJsUrlClient() : null),
    [configured]
  );

  const [state, formAction, isPending] = useActionState<MidtransCheckoutState, FormData>(
    prepareMidtransCheckout,
    { ok: false }
  );

  if (!snapUrl) return null;

  return (
    <div className={className}>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertTriangle className="size-5" /> Bayar dengan Midtrans
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Pilih metode pembayaran (QRIS, VA, E-Wallet, Kartu Kredit) di layar Midtrans.
            Nominal sudah dikunci: <b>{formatRupiah(amount)}</b>.
          </p>
          <form action={formAction} className="space-y-3">
            <input type="hidden" name="bookingId" value={bookingId} />
            <PayButton disabled={isPending} token={state.token} />
          </form>
          {state.message && !state.ok ? (
            <p className="text-xs text-destructive">{state.message}</p>
          ) : null}
          <p className="text-xs text-muted-foreground">
            Verifikasi pembayaran otomatis lewat webhook Midtrans. Jika tidak muncul,
            gunakan tombol konfirmasi transfer manual di bawah.
          </p>
          <SnapLoader src={snapUrl} />
        </CardContent>
      </Card>
    </div>
  );
}
