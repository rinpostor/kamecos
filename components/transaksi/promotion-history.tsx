"use client";

import { Megaphone, Printer } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatCurrency, formatDate, formatDateTime } from "@/app/admin/format";
import type { PromotionTransactionRow } from "@/app/transaksi/types";
import Link from "next/link";

function EmptyState() {
  return (
    <Card className="mt-4">
      <CardContent className="py-12 text-center">
        <Megaphone className="mx-auto size-12 text-muted-foreground mb-4" />
        <h3 className="text-lg font-semibold">Belum ada transaksi promosi</h3>
        <p className="mt-2 text-sm text-muted-foreground">
          Belum ada pembelian paket promosi dari kameko maupun cosplayer.
        </p>
      </CardContent>
    </Card>
  );
}

const PROMOTION_STATUS: Record<
  PromotionTransactionRow["status"],
  { label: string; variant: "default" | "secondary" | "destructive" | "outline" }
> = {
  paid: { label: "Berhasil", variant: "default" },
  pending: { label: "Menunggu Pembayaran", variant: "secondary" },
  rejected: { label: "Ditolak", variant: "destructive" },
  failed: { label: "Gagal", variant: "destructive" },
  refunded: { label: "Direfund", variant: "outline" },
};

function promotionMethodLabel(method: string | null) {
  if (!method) return "-";
  if (method === "qris") return "QRIS";
  if (method === "manual_transfer") return "Transfer Manual";
  return method;
}

// Promotion History Tab
export function PromotionHistoryTab({
  rows,
  isAdmin,
}: {
  rows: PromotionTransactionRow[];
  isAdmin: boolean;
}) {
  if (rows.length === 0) {
    return <EmptyState />;
  }

  const paidTotal = rows
    .filter((row) => row.status === "paid")
    .reduce((sum, row) => sum + row.priceCents / 100, 0);

  return (
    <div className="space-y-4 mt-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          Menampilkan {rows.length} transaksi promosi
          {paidTotal > 0 ? ` · total berhasil ${formatCurrency(paidTotal)}` : ""}
        </p>
        <Button variant="outline" size="sm" onClick={() => window.print()}>
          <Printer className="mr-2 size-4" />
          Cetak
        </Button>
      </div>

      <div
        className="rounded-lg border overflow-x-auto"
        role="region"
        aria-label="Daftar transaksi promosi"
        tabIndex={0}
      >
        <table className="w-full min-w-[820px] text-sm">
          <thead className="bg-muted/50">
            <tr>
              <th className="text-left p-3 font-medium">Tanggal</th>
              {isAdmin && <th className="text-left p-3 font-medium">Pembeli</th>}
              <th className="text-left p-3 font-medium">Paket</th>
              <th className="text-right p-3 font-medium">Nominal</th>
              <th className="text-center p-3 font-medium">Status</th>
              <th className="text-left p-3 font-medium hidden md:table-cell">Metode</th>
              <th className="text-left p-3 font-medium hidden lg:table-cell">Masa Aktif</th>
              <th className="text-right p-3 font-medium">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((row) => {
              const status = PROMOTION_STATUS[row.status];
              return (
                <tr key={`${row.kind}-${row.id}`} className="hover:bg-muted/30">
                  <td className="p-3 whitespace-nowrap">
                    <div>{formatDateTime(row.createdAt)}</div>
                    <div className="text-xs text-muted-foreground">
                      {row.kind === "kameko" ? "Promosi Kameko" : "Promosi Cosplayer"}
                    </div>
                  </td>
                  {isAdmin && (
                    <td className="p-3">
                      <div className="font-medium">{row.ownerName}</div>
                      {row.ownerHandle && (
                        <div className="text-xs text-muted-foreground">{row.ownerHandle}</div>
                      )}
                    </td>
                  )}
                  <td className="p-3">
                    <div className="font-medium">{row.planName}</div>
                    <div className="text-xs text-muted-foreground">{row.durationDays} hari</div>
                  </td>
                  <td className="p-3 text-right font-medium tabular-nums">
                    {formatCurrency(row.priceCents / 100)}
                  </td>
                  <td className="p-3 text-center">
                    <Badge variant={status.variant} className="text-xs">
                      {status.label}
                    </Badge>
                    {row.status === "rejected" && row.rejectionReason ? (
                      <p className="mt-1 text-xs text-destructive">{row.rejectionReason}</p>
                    ) : null}
                  </td>
                  <td className="p-3 hidden md:table-cell">
                    <div>{promotionMethodLabel(row.paymentMethod)}</div>
                    {row.paymentRef && (
                      <div className="text-xs text-muted-foreground">{row.paymentRef}</div>
                    )}
                  </td>
                  <td className="p-3 hidden lg:table-cell text-muted-foreground">
                    {row.startedAt || row.endedAt ? (
                      <>
                        {row.startedAt ? formatDate(row.startedAt) : "-"}
                        {" — "}
                        {row.endedAt ? formatDate(row.endedAt) : "-"}
                      </>
                    ) : (
                      "-"
                    )}
                  </td>
                  <td className="p-3 text-right">
                    {!isAdmin && row.status === "pending" ? (
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/dashboard/${row.kind}/promosi/${row.id}/bayar`}>Bayar</Link>
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">-</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
