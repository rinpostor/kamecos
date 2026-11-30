"use client";

import { CreditCard } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  formatRupiah,
} from "@/lib/booking-shared";

type PaketTabProps = {
  packages: Array<{
    id: string;
    name: string;
    price: number | null;
    description: string | null;
    features: string[];
    duration_label: string | null;
    photo_count: number | null;
    edited_count: number | null;
    revisions: number | null;
  }>;
};

function emptyState() {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground sm:p-16">
      <CreditCard className="mb-3 size-6 opacity-50" aria-hidden="true" />
      <h3 className="mb-1 font-medium text-foreground">Belum ada paket platform</h3>
      <p>
        Paket layanan akan ditampilkan di sini setelah ditetapkan admin
        platform.
      </p>
    </div>
  );
}

export function PaketTab({ packages }: PaketTabProps) {
  if (packages.length === 0) return emptyState();

  return (
    <div className="space-y-4">
      <div className="rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-base font-semibold">Paket platform</h2>
          <p className="text-xs text-muted-foreground">
            Harga paket ditetapkan platform dan sama untuk semua kameko.
            Nama tampil dapat disesuaikan pada tahap berikutnya.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {packages.map((pkg) => (
            <Card key={pkg.id} className="flex flex-col h-full border border-border">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="text-base font-semibold">{pkg.name}</CardTitle>
                  {pkg.price == null ? (
                    <span className="text-xs font-medium text-muted-foreground border border-border rounded px-2 py-0.5">
                      Custom
                    </span>
                  ) : null}
                </div>
                <p className="text-sm text-muted-foreground mt-1">
                  {pkg.description ?? "-"}
                </p>
              </CardHeader>
              <CardContent className="space-y-2 flex-1">
                {pkg.duration_label && (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Durasi</span>
                    <span>{pkg.duration_label}</span>
                  </div>
                )}
                {pkg.photo_count != null && (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Foto</span>
                    <span>{pkg.photo_count}</span>
                  </div>
                )}
                {pkg.edited_count != null && (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Diedit</span>
                    <span>{pkg.edited_count}</span>
                  </div>
                )}
                {pkg.revisions != null && (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Revisi</span>
                    <span>{pkg.revisions}</span>
                  </div>
                )}
                {pkg.price != null && (
                  <div className="mt-2 pt-2 border-t flex justify-between font-semibold">
                    <span className="text-muted-foreground">Harga</span>
                    <span>{formatRupiah(pkg.price)}</span>
                  </div>
                )}
              </CardContent>
              <CardContent className="space-y-1 border-t pt-3 pb-3">
                <p className="text-xs text-muted-foreground font-medium mb-1">
                  Fitur
                </p>
                <ul className="space-y-1 text-sm text-muted-foreground">
                  {(pkg.features ?? []).map((feature, index) => (
                    <li key={index} className="flex items-center gap-1.5">
                      <span className="size-3.5 text-primary">✓</span>
                      {feature}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
