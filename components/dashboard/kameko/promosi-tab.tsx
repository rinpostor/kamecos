"use client";

import { useState, useEffect } from "react";
import { useActionState } from "react";
import { CheckCircle2, Clock, Crown, Loader2, QrCode } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import {
  createPromotionPurchase,
  getPromotionPlans,
  getMyPromotionPurchases,
  type PromotionPlan,
} from "@/app/dashboard/kameko/actions";

import { clickThroughRate, type PromotedMetrics } from "@/lib/promotion-shared";

type PromosiTabProps = {
  metrics: PromotedMetrics;
  isVerified: boolean;
  portfolioCount: number;
};

function formatDate(value: string | null) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

// Menerima RUPIAH. Pemanggil sudah mengonversi price_cents (sen) ke rupiah
// lewat /100; jangan dibagi 100 lagi.
function formatCurrency(rupiah: number) {
  return "Rp " + rupiah.toLocaleString("id-ID");
}

function formatRelativeDate(value: string | null) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight">{value}</p>
      {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function PlanCard({ plan, selected, onSelect }: { plan: PromotionPlan; selected: boolean; onSelect: () => void }) {
  return (
    <label
      className={`relative rounded-xl border-2 p-4 transition-all cursor-pointer ${
        selected
          ? "border-primary bg-gradient-to-r from-secondary to-muted"
          : "border-border hover:border-primary/40"
      }`}
    >
      <input
        type="radio"
        name="promotionPlan"
        checked={selected}
        onChange={onSelect}
        className="sr-only"
      />
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold">{plan.name}</span>
            <Badge variant="outline" className="text-xs">{plan.durationDays} hari</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{plan.description}</p>
          <p className="mt-2 text-xl font-bold text-primary">{formatCurrency(plan.priceCents / 100)}</p>
        </div>
        {selected && (
          <CheckCircle2 className="absolute top-2 right-2 size-4 text-primary" />
        )}
      </div>
    </label>
  );
}

function PurchaseHistory({ purchases }: { purchases: Array<{
  id: string;
  planName: string;
  durationDays: number;
  priceCents: number;
  status: string;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
}> }) {
  if (purchases.length === 0) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-muted-foreground">
          Belum ada riwayat pembelian promosi.
        </CardContent>
      </Card>
    );
  }

  const statusBadge = (status: string) => {
    const variants: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
      paid: "default",
      pending: "outline",
      failed: "destructive",
      refunded: "secondary",
    };
    const labels: Record<string, string> = {
      paid: "Berhasil",
      pending: "Menunggu Pembayaran",
      failed: "Gagal",
      refunded: "Direfund",
    };
    return <Badge variant={variants[status] ?? "outline"}>{labels[status] ?? status}</Badge>;
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Clock className="size-4" /> Riwayat Pembelian Promosi
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {purchases.map((p) => (
            <div key={p.id} className="rounded-lg border p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium">{p.planName} ({p.durationDays} hari)</p>
                  <p className="text-sm text-muted-foreground">{formatCurrency(p.priceCents / 100)}</p>
                </div>
                {statusBadge(p.status)}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                <span>Dibuat: {formatRelativeDate(p.createdAt)}</span>
                {p.startedAt && <span>Mulai: {formatRelativeDate(p.startedAt)}</span>}
                {p.endedAt && <span>Berakhir: {formatRelativeDate(p.endedAt)}</span>}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export function PromosiTab({
  metrics,
  isVerified,
  portfolioCount,
}: PromosiTabProps) {
  const active = metrics.active;
  const ctr = clickThroughRate(metrics);

  const gates = [
    { label: "Profil terverifikasi", ok: isVerified },
    { label: "Minimal 1 item portofolio", ok: portfolioCount >= 1 },
  ];
  const qualifies = gates.every((g) => g.ok);

  // Server-side data fetching via useActionState (initial load)
  const [plans, setPlans] = useState<PromotionPlan[]>([]);
  const [purchases, setPurchases] = useState<Array<{
    id: string;
    planName: string;
    durationDays: number;
    priceCents: number;
    status: string;
    startedAt: string | null;
    endedAt: string | null;
    createdAt: string;
  }>>([]);

  // Load plans & purchases on mount
  useEffect(() => {
    let mounted = true;
    async function load() {
      const [plansData, purchasesData] = await Promise.all([
        getPromotionPlans(),
        getMyPromotionPurchases(),
      ]);
      if (mounted) {
        setPlans(plansData);
        setPurchases(purchasesData);
      }
    }
    load();
    return () => { mounted = false; };
  }, []);

  // Form state: useActionState agar redirect dari server action berfungsi.
  const [selectedPlan, setSelectedPlan] = useState<PromotionPlan | null>(null);
  const [purchaseState, purchaseAction, purchasePending] = useActionState(
    createPromotionPurchase,
    { status: "idle" as "idle" | "error" | "success", message: null as string | null },
  );

  return (
    <div className="space-y-5">
      {/* Status Promosi Aktif */}
      <div className="rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Status Dipromosikan</h2>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">
              Label &ldquo;Dipromosikan&rdquo; tampil pada kartu di beranda dan jelajah,
              serta pada profilmu. Urutan pencarian tetap organik.
            </p>
          </div>
          <Badge variant={active ? "default" : "secondary"}>
            {active ? "Aktif" : "Tidak aktif"}
          </Badge>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">
          {active ? (
            <>
              Aktif sampai <span className="font-medium text-foreground">{formatDate(metrics.activeUntil)}</span>.
            </>
          ) : (
            "Belum ada masa promosi aktif untuk akun ini."
          )}
        </p>
      </div>

      {/* Metrics */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metric label="Impresi" value={metrics.impressions.toLocaleString("id-ID")} hint={`${metrics.days} hari terakhir`} />
        <Metric label="Klik profil" value={metrics.profileClicks.toLocaleString("id-ID")} hint={`CTR ${ctr.toFixed(1)}%`} />
        <Metric label="Booking dimulai" value={metrics.bookingsStarted.toLocaleString("id-ID")} hint="Dari slot yang dipromosikan" />
        <Metric label="Booking dibayar" value={metrics.bookingsPaid.toLocaleString("id-ID")} hint="Hasil akhir (ROI)" />
      </div>

      {/* Syarat Ikut Program */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Syarat ikut program</CardTitle>
          <CardDescription>
            Promosi hanya ditampilkan untuk fotografer yang lolos semua syarat. Ini melindungi
            cosplayer dari penawaran berkualitas rendah.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {gates.map((gate) => (
            <div key={gate.label} className="flex items-center justify-between gap-3 text-sm">
              <span className="text-muted-foreground">{gate.label}</span>
              <Badge variant={gate.ok ? "default" : "destructive"}>
                {gate.ok ? "Terpenuhi" : "Belum"}
              </Badge>
            </div>
          ))}
          <p className="pt-2 text-xs text-muted-foreground">
            {qualifies
              ? "Semua syarat terpenuhi. Anda bisa membeli paket promosi di bawah."
              : "Lengkapi syarat di atas sebelum membeli paket promosi."}
          </p>
        </CardContent>
      </Card>

      {/* Paket Promosi & Form Beli */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Crown className="size-4" /> Paket Promosi
          </CardTitle>
          <CardDescription>
            Pilih paket di bawah. Setelah pesanan dibuat, Anda diarahkan ke halaman pembayaran
            QRIS dinamis — bayar, tekan konfirmasi, dan promosi aktif.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={purchaseAction} className="space-y-4">
            <input type="hidden" name="planId" value={selectedPlan?.id ?? ""} />
            <div className="grid gap-3 sm:grid-cols-3">
              {plans.map((plan) => (
                <PlanCard
                  key={plan.id}
                  plan={plan}
                  selected={selectedPlan?.id === plan.id}
                  onSelect={() => setSelectedPlan(plan)}
                />
              ))}
            </div>

            {!qualifies && (
              <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive flex items-center gap-2">
                <span className="size-4" aria-hidden="true">⚠</span>
                Anda belum memenuhi syarat promosi (profil belum terverifikasi, belum punya portofolio, atau ada booking sengketa).
              </div>
            )}
            {purchaseState.status === "error" && purchaseState.message ? (
              <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
                {purchaseState.message}
              </div>
            ) : null}

            <Button
              type="submit"
              disabled={!selectedPlan || !qualifies || purchasePending}
              className="w-full py-3 mt-4"
            >
              {purchasePending ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" />
                  Memproses...
                </>
              ) : (
                <>
                  <QrCode className="mr-2 size-4" />
                  {qualifies ? "Buat Pesanan & Bayar via QRIS" : "Lengkapi Syarat Terlebih Dahulu"}
                </>
              )}
            </Button>

            <p className="text-center text-xs text-muted-foreground mt-2">
              Pembayaran via QRIS dinamis (GoPay, OVO, DANA, m-banking). Promosi aktif setelah konfirmasi.
            </p>
          </form>
        </CardContent>
    </Card>

      {/* Riwayat Pembelian */}
      <PurchaseHistory purchases={purchases} />

      {/* Cara Kerja Pengukuran */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Cara kerja pengukuran</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-sm text-muted-foreground">
          <p>Impresi dicatat saat slot berlabel tampil di halaman.</p>
          <p>Klik profil dicatat saat pengunjung membuka profil dari slot tersebut.</p>
          <p>Booking dimulai & dibayar dicatat dari alur booking yang benar-benar terjadi.</p>
          <p className="pt-2 text-xs">
            Angka di atas dihitung dari data nyata; slot kosong berarti belum ada kunjungan.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}