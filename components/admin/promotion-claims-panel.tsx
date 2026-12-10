"use client";

import { useActionState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

import {
  adminRejectCosplayerPromotionPayment,
  adminVerifyCosplayerPromotionPayment,
} from "@/app/dashboard/cosplayer/actions";
import {
  adminRejectPromotionPayment,
  adminVerifyPromotionPayment,
} from "@/app/dashboard/kameko/actions";
import { formatRupiah } from "@/lib/booking-shared";
import { EmptyState, PanelHeading } from "@/app/admin/shared";

import type { PromotionPaymentClaim } from "@/app/admin/data";

function formatDate(iso: string) {
  return new Date(iso).toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

type VerifyState = { status: string; message: string | null };
type VerifyAction = (prev: VerifyState, formData: FormData) => Promise<VerifyState>;

/** Satu baris tombol verifikasi; punya useActionState sendiri agar tiap klaim independen. */
function VerifyClaimButton({ claim }: { claim: PromotionPaymentClaim }) {
  // Kedua action punya bentuk state yang sama, hanya nama tipenya yang beda.
  const action = (claim.ownerType === "kameko"
    ? adminVerifyPromotionPayment
    : adminVerifyCosplayerPromotionPayment) as VerifyAction;

  const [state, formAction, pending] = useActionState<VerifyState, FormData>(action, {
    status: "idle",
    message: null,
  });

  if (state.status === "success") {
    return (
      <p className="text-xs font-medium text-emerald-700">{state.message}</p>
    );
  }

  return (
    <form action={formAction} className="space-y-1">
      <input type="hidden" name="purchaseId" value={String(claim.id)} />
      <Button
        type="submit"
        variant="default"
        className="min-h-10 w-full sm:w-auto"
        disabled={pending}
      >
        {pending ? "Memverifikasi..." : "Verifikasi & aktifkan"}
      </Button>
      {state.status === "error" && state.message ? (
        <p className="text-xs text-destructive">{state.message}</p>
      ) : null}
    </form>
  );
}

/** Form penolakan klaim: alasan wajib diisi agar tercatat di pembelian. */
function RejectClaimForm({ claim }: { claim: PromotionPaymentClaim }) {
  const action = (claim.ownerType === "kameko"
    ? adminRejectPromotionPayment
    : adminRejectCosplayerPromotionPayment) as VerifyAction;

  const [state, formAction, pending] = useActionState<VerifyState, FormData>(action, {
    status: "idle",
    message: null,
  });

  if (state.status === "success") {
    return <p className="text-xs font-medium text-muted-foreground">{state.message}</p>;
  }

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="purchaseId" value={String(claim.id)} />
      <Input
        name="reason"
        placeholder="Alasan penolakan (wajib)"
        required
        minLength={5}
        maxLength={300}
        className="min-h-10"
      />
      <Button
        type="submit"
        variant="outline"
        className="min-h-10 w-full sm:w-auto"
        disabled={pending}
      >
        {pending ? "Menolak..." : "Tolak klaim"}
      </Button>
      {state.status === "error" && state.message ? (
        <p className="text-xs text-destructive">{state.message}</p>
      ) : null}
    </form>
  );
}

export function PromotionClaimsPanel({
  claims = [],
}: {
  claims?: PromotionPaymentClaim[];
}) {
  return (
    <section className="space-y-3">
      <PanelHeading
        title="Klaim pembayaran promosi menunggu verifikasi"
        description="Pembeli sudah menekan “Saya sudah bayar”. Setelah transfer terkonfirmasi, tekan verifikasi untuk mengaktifkan promosi sesuai durasi paket. Bila dana tidak masuk, tolak klaim beserta alasannya."
      />

      {claims.length === 0 ? (
        <EmptyState
          title="Tidak ada klaim menunggu"
          description="Klaim pembayaran promosi (kameko & cosplayer) yang menunggu verifikasi admin akan muncul di sini."
        />
      ) : (
        <div className="space-y-3">
          {claims.map((claim) => (
            <Card key={`${claim.ownerType}-${claim.id}`} className="gap-0 py-0 shadow-none">
              <CardContent className="flex flex-col gap-4 p-5 sm:p-6 md:flex-row md:items-start md:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="break-words text-base font-semibold">{claim.ownerName}</h3>
                    <Badge variant={claim.ownerType === "kameko" ? "default" : "secondary"}>
                      {claim.ownerType === "kameko" ? "Kameko" : "Cosplayer"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {claim.planName} · {claim.durationDays} hari ·{" "}
                    <span className="font-medium text-foreground">
                      {formatRupiah(Math.round(claim.priceCents / 100))}
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Kode <span className="font-mono">{claim.paymentRef ?? "-"}</span> · diklaim{" "}
                    {formatDate(claim.createdAt)}
                  </p>
                </div>
                <div className="w-full shrink-0 space-y-2 md:w-64">
                  <VerifyClaimButton claim={claim} />
                  <RejectClaimForm claim={claim} />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}
