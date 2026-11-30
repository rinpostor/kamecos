"use client";

import { useActionState, useState } from "react";
import { ArrowRight, Loader2 } from "lucide-react";

import {
  updateBookingStatus,
} from "@/app/dashboard/kameko/actions";
import { initialKamekoActionState } from "@/app/dashboard/kameko/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ProgressBadge } from "@/components/dashboard/kameko/progress-badge";
import Link from "next/link";

type BookingTabProps = {
  bookings: Array<{
    id: string;
    status: string;
    payment_status: string | null;
    slot_date: string;
    start_time: string | null;
    end_time: string | null;
    brief: string | null;
    total_amount: number;
    kameko_payout: number | null;
    created_at: string;
    cosplayer_name: string;
    cosplayer_handle: string | null;
    package_name: string;
    progress_note: string | null;
    package_revisions: number | null;
  }>;
};

const STATUS_LABELS: Record<string, string> = {
  menunggu_konfirmasi: "Menunggu konfirmasi",
  dikonfirmasi: "Dikonfirmasi",
  dibayar: "Dibayar",
  pemotretan: "Pemotretan",
  selesai: "Selesai",
  dibatalkan: "Dibatalkan",
  direfund: "Direfund",
  dikembalikan: "Dikembalikan",
  refund_diproses: "Refund diproses",
};

function statusVariant(status: string) {
  switch (status) {
    case "menunggu_konfirmasi":
      return "secondary";
    case "dikonfirmasi":
    case "dibayar":
    case "pemotretan":
      return "default";
    case "selesai":
      return "outline";
    default:
      return "destructive";
  }
}

function formatDateId(dateStr: string | null | undefined) {
  if (!dateStr) return "-";
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

function formatTimeRange(start?: string | null, end?: string | null) {
  const s = start ? String(start).slice(0, 5) : "";
  const e = end ? String(end).slice(0, 5) : "";
  if (s && e) return `${s}–${e} WIB`;
  if (s) return `${s} WIB`;
  return "Waktu fleksibel";
}

function formatRupiah(n: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);
}

type StatusAction = {
  label: string;
  status: string;
  variant: "default" | "secondary" | "destructive" | "outline";
  confirmation: string;
};

function actionsFor(status: string): StatusAction[] {
  switch (status) {
    case "menunggu_konfirmasi":
      return [
        {
          label: "Terima",
          status: "dikonfirmasi",
          variant: "default",
          confirmation: "Terima booking ini? Status akan menjadi Dikonfirmasi.",
        },
        {
          label: "Tolak",
          status: "dibatalkan",
          variant: "destructive",
          confirmation: "Tolak booking ini? Status akan menjadi Dibatalkan.",
        },
      ];
    case "dikonfirmasi":
      return [
        {
          label: "Tandai Dibayar",
          status: "dibayar",
          variant: "default",
          confirmation: "Tandai bahwa pembayaran penuh sudah dilakukan?",
        },
      ];
    case "dibayar":
      return [
        {
          label: "Mulai Sesi",
          status: "pemotretan",
          variant: "default",
          confirmation: "Mulai sesi pemotretan untuk booking ini?",
        },
      ];
    case "pemotretan":
      return [
        {
          label: "Selesai",
          status: "selesai",
          variant: "default",
          confirmation: "Tandai sesi pemotretan ini sebagai selesai?",
        },
      ];
    default:
      return [];
  }
}

function StatusActionButton({
  bookingId,
  action,
}: {
  bookingId: string;
  action: StatusAction;
}) {
  const [state, formAction, pending] = useActionState(
    updateBookingStatus,
    initialKamekoActionState,
  );

  return (
    <form
      action={formAction}
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        if (action.confirmation && !window.confirm(action.confirmation)) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="bookingId" value={bookingId} />
      <input type="hidden" name="status" value={action.status} />
      <Button
        type="submit"
        variant={action.variant}
        disabled={pending}
        className="min-h-11 text-xs sm:text-sm"
      >
        {pending ? (
          <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
        ) : null}
        {pending ? "Memproses..." : action.label}
      </Button>
      {state.message ? (
        <p
          className={
            state.status === "error"
              ? "w-full text-sm text-destructive"
              : "w-full text-sm text-muted-foreground"
          }
          role={state.status === "error" ? "alert" : "status"}
        >
          {state.message}
        </p>
      ) : null}
    </form>
  );
}

function emptyState() {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground sm:p-16">
      <div className="mb-3 size-6 opacity-50" aria-hidden="true" />
      <h3 className="mb-1 font-medium text-foreground">Belum ada booking masuk</h3>
      <p>
        Booking dari cosplayer akan muncul di sini setelah dikonfirmasi atau
        ditolak.
      </p>
    </div>
  );
}

export function BookingTab({ bookings }: BookingTabProps) {
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const filtered = bookings.filter(
    (b) => statusFilter === "all" || b.status === statusFilter,
  );

  if (filtered.length === 0) {
    return emptyState();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="statusFilter" className="text-xs text-muted-foreground">
            Filter status
          </label>
          <select
            id="statusFilter"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="border border-input bg-transparent px-3 py-2 rounded-md text-sm focus-visible:border-ring focus-visible:ring-ring/50"
          >
            <option value="all">Semua status</option>
            <option value="menunggu_konfirmasi">Menunggu Konfirmasi</option>
            <option value="dikonfirmasi">Dikonfirmasi</option>
            <option value="dibayar">Dibayar</option>
            <option value="pemotretan">Pemotretan</option>
            <option value="selesai">Selesai</option>
            <option value="dibatalkan">Dibatalkan</option>
          </select>
        </div>
        <p className="text-sm text-muted-foreground">
          {filtered.length} booking{dashboardCount(filtered)}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((booking) => (
          <Card key={booking.id} className="flex flex-col h-full">
            <CardHeader className="flex flex-row items-start justify-between gap-3 pb-3">
              <div className="min-w-0 space-y-0.5">
                <p className="font-semibold leading-tight truncate">
                  {booking.cosplayer_name}
                </p>
                {booking.cosplayer_handle ? (
                  <p className="text-xs text-muted-foreground truncate">
                    @{booking.cosplayer_handle}
                  </p>
                ) : null}
              </div>
              <Badge variant={statusVariant(booking.status)}>
                {STATUS_LABELS[booking.status] ?? booking.status}
              </Badge>
              {booking.status === "pemotretan" && (
                <ProgressBadge
                  booking={{
                    id: booking.id,
                    status: booking.status,
                    progress_note: booking.progress_note,
                    package_name: booking.package_name,
                    package_revisions: booking.package_revisions,
                    total_amount: booking.total_amount,
                    slot_date: booking.slot_date,
                  }}
                />
              )}
            </CardHeader>
            <CardContent className="space-y-3 flex-1">
              <div className="space-y-2 text-sm">
                <div className="flex justify-between gap-4">
                  <span className="text-muted-foreground">Paket</span>
                  <span className="font-medium truncate">{booking.package_name}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-muted-foreground">Tanggal</span>
                  <span className="font-medium">{formatDateId(booking.slot_date)}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-muted-foreground">Waktu</span>
                  <span className="font-medium">
                    {formatTimeRange(booking.start_time, booking.end_time)}
                  </span>
                </div>
                <div className="border-t pt-2" />
                <div className="flex justify-between gap-4 font-semibold">
                  <span className="text-muted-foreground">Total</span>
                  <span>{formatRupiah(booking.total_amount)}</span>
                </div>
                {booking.kameko_payout != null && (
                  <div className="mt-1 flex justify-between gap-4 text-xs text-muted-foreground">
                    <span>Pengawatan kameko</span>
                    <span>{formatRupiah(booking.kameko_payout)}</span>
                  </div>
                )}
              </div>
            </CardContent>
            <CardContent className="space-y-2 border-t pt-3 pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                <Link
                  href={`/booking/${booking.id}`}
                  className="inline-flex items-center gap-1.5 rounded-md border border-input bg-transparent px-3 py-1.5 text-xs font-medium hover:bg-accent transition-colors"
                >
                  <ArrowRight className="mr-1 size-3.5" aria-hidden="true" />
                  Lihat detail
                </Link>
                {actionsFor(booking.status).map((action, index) => (
                  <StatusActionButton
                    key={index}
                    bookingId={booking.id}
                    action={action}
                  />
                ))}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

function dashboardCount(bookings: Array<{ id: string }>) {
  return bookings.length > 1 ? " ditemukan" : "";
}
