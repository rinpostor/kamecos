"use client";

import { Wallet } from "lucide-react";

import { formatRupiah } from "@/lib/booking-shared";

type WalletTabProps = {
  transactions: Array<{
    id: string;
    booking_id: string | null;
    amount: number;
    txn_type: string;
    status: string;
    description: string | null;
    created_at: string;
  }>;
  totalSaldo: number;
};

const TYPE_LABELS: Record<string, string> = {
  kredit: "Kredit",
  debit: "Debit",
};

function emptyState() {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground sm:p-16">
      <Wallet className="mb-3 size-6 opacity-50" aria-hidden="true" />
      <h3 className="mb-1 font-medium text-foreground">Belum ada transaksi dompet</h3>
      <p>
        Transaksi pencairan dan saldo akan muncul di sini setelah diproses
        admin platform.
      </p>
    </div>
  );
}

export function WalletTab({ transactions, totalSaldo }: WalletTabProps) {
  if (transactions.length === 0) return emptyState();

  return (
    <div className="space-y-5">
      <div className="rounded-xl border bg-card p-4">
        <div className="flex justify-between items-baseline gap-2 mb-1">
          <span className="text-muted-foreground text-sm">Total saldo</span>
          <span className="text-2xl font-bold">{formatRupiah(totalSaldo)}</span>
        </div>
        <p className="text-xs text-muted-foreground">
          Jumlah saldo kredit dikurangi debit dari semua transaksi dompet dengan
          status selesai.
        </p>
      </div>

      <div className="rounded-xl border bg-card p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-base font-semibold">Riwayat transaksi</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b">
                <th className="pb-3 text-left text-muted-foreground font-medium">Tanggal</th>
                <th className="pb-3 text-left text-muted-foreground font-medium">Jenis</th>
                <th className="pb-3 text-left text-muted-foreground font-medium">Nominal</th>
                <th className="pb-3 text-left text-muted-foreground font-medium">Status</th>
                <th className="pb-3 text-left text-muted-foreground font-medium">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {transactions.map((tx) => (
                <tr key={tx.id} className="group">
                  <td className="py-4">
                    <span className="font-medium">
                      {new Intl.DateTimeFormat("id-ID", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        timeZone: "UTC",
                      }).format(new Date(tx.created_at))}
                    </span>
                  </td>
                  <td className="py-4">
                    <span className={`font-medium ${tx.txn_type === "kredit" ? "text-primary" : "text-muted-foreground"}`}>
                      {TYPE_LABELS[tx.txn_type] ?? tx.txn_type}
                    </span>
                  </td>
                  <td className="py-4 font-medium">
                    {tx.txn_type === "kredit" ? "+" : "-"}
                    {formatRupiah(tx.amount)}
                  </td>
                  <td className="py-4">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${
                        tx.status === "selesai"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-100"
                          : "bg-muted text-muted-foreground border border-border"
                      }`}
                    >
                      {tx.status === "selesai" ? "Selesai" : tx.status}
                    </span>
                  </td>
                  <td className="py-4 text-muted-foreground">
                    {tx.description ?? "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
