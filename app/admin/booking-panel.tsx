import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

import { cancelBooking, disputeBooking, refundBooking, verifyPayment } from "./actions";
import type { AdminBooking, AdminBookingTransaction } from "./data";
import { bookingStatusLabel, formatCurrency, formatDate, paymentStatusLabel } from "./format";
import { EmptyState, PanelHeading } from "./shared";
import { SubmitButton } from "./submit-button";

function bookingBadgeVariant(status: AdminBooking["status"]) {
  if (status === "batal" || status === "sengketa") return "destructive" as const;
  if (status === "selesai" || status === "dikonfirmasi") return "default" as const;
  return "secondary" as const;
}

export function BookingPanel({
  bookings,
  transactions,
}: {
  bookings: AdminBooking[];
  transactions: AdminBookingTransaction[];
}) {
  return (
    <section>
      <PanelHeading
        title="Moderasi booking"
        description="Menampilkan 200 booking terbaru. Pembatalan tidak otomatis membuat refund, sehingga pemeriksaan pembayaran tetap dilakukan terpisah."
      />

      <div className="mb-10">
        <h2 className="text-lg font-semibold">Riwayat transaksi booking</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Semua pembayaran dan refund booking, terbaru lebih dulu.
        </p>
        {transactions.length === 0 ? (
          <p className="mt-4 rounded-lg border px-4 py-6 text-center text-sm text-muted-foreground">
            Belum ada transaksi pembayaran booking.
          </p>
        ) : (
          <div
            className="mt-4 overflow-x-auto rounded-lg border"
            role="region"
            aria-label="Riwayat transaksi booking"
            tabIndex={0}
          >
            <table className="w-full min-w-[860px] text-sm">
              <thead className="bg-muted/50">
                <tr>
                  <th className="p-3 text-left font-medium">Tanggal</th>
                  <th className="p-3 text-left font-medium">Booking</th>
                  <th className="p-3 text-left font-medium">Cosplayer</th>
                  <th className="p-3 text-left font-medium">Kameko</th>
                  <th className="p-3 text-left font-medium">Paket</th>
                  <th className="p-3 text-left font-medium">Jenis</th>
                  <th className="p-3 text-right font-medium">Nominal</th>
                  <th className="p-3 text-center font-medium">Status</th>
                  <th className="p-3 text-left font-medium">Metode</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {transactions.map((row) => (
                  <tr key={row.id} className="hover:bg-muted/30">
                    <td className="whitespace-nowrap p-3">{formatDate(row.created_at)}</td>
                    <td className="p-3 font-mono text-xs">#{row.booking_id.slice(0, 8)}</td>
                    <td className="p-3">{row.cosplayer_name}</td>
                    <td className="p-3">{row.kameko_name}</td>
                    <td className="p-3">{row.package_name}</td>
                    <td className="p-3">{row.payment_type === "refund" ? "Refund" : "Pembayaran"}</td>
                    <td className="p-3 text-right font-medium tabular-nums">
                      {formatCurrency(row.amount)}
                    </td>
                    <td className="p-3 text-center">
                      <Badge variant={row.status === "dibayar" ? "default" : row.status === "dikembalikan" ? "destructive" : "secondary"}>
                        {paymentStatusLabel(row.status)}
                      </Badge>
                    </td>
                    <td className="p-3">
                      <div>{row.gateway ?? "-"}</div>
                      {row.gateway_ref ? (
                        <div className="text-xs text-muted-foreground">{row.gateway_ref}</div>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {bookings.length === 0 ? (
        <EmptyState
          title="Belum ada booking"
          description="Booking yang dibuat cosplayer akan muncul di sini untuk dipantau admin."
        />
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => {
            const canCancel = booking.status !== "selesai" && booking.status !== "batal";
            const canDispute = booking.status !== "batal" && booking.status !== "sengketa";
            const canRefund = booking.payment_status === "dibayar";
            const canVerify = booking.payment_status === "menunggu";
            return (
              <Card key={booking.id} className="gap-0 py-0 shadow-none">
                <CardContent className="p-5 sm:p-6">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-mono text-sm font-semibold">#{booking.id.slice(0, 8)}</h3>
                        <Badge variant={bookingBadgeVariant(booking.status)}>
                          {bookingStatusLabel(booking.status)}
                        </Badge>
                        <Badge variant={booking.payment_status === "dibayar" ? "default" : "secondary"}>
                          {paymentStatusLabel(booking.payment_status)}
                        </Badge>
                      </div>
                      <p className="mt-3 font-medium">{booking.package_name}</p>
                      <p className="mt-1 break-words text-sm text-muted-foreground">
                        {booking.cosplayer_name} dengan {booking.kameko_name}
                      </p>
                    </div>
                    <div className="shrink-0 lg:text-right">
                      <p className="text-lg font-semibold">{formatCurrency(booking.total_amount)}</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Biaya layanan {formatCurrency(booking.service_fee)}
                      </p>
                    </div>
                  </div>

                  <dl className="mt-4 grid gap-3 border-t pt-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
                    <div>
                      <dt className="text-muted-foreground">Jadwal sesi</dt>
                      <dd className="mt-1 font-medium">
                        {formatDate(booking.slot_date)}
                        {booking.start_time ? ` · ${booking.start_time.slice(0, 5)}` : ""}
                        {booking.end_time ? `–${booking.end_time.slice(0, 5)}` : ""}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Dibuat</dt>
                      <dd className="mt-1 font-medium">{formatDate(booking.created_at)}</dd>
                    </div>
                    <div className="sm:col-span-2 lg:col-span-1">
                      <dt className="text-muted-foreground">Catatan progres</dt>
                      <dd className="mt-1 break-words font-medium">{booking.progress_note ?? "Belum ada catatan"}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Bukti transfer</dt>
                      <dd className="mt-1 font-medium">
                        {booking.payment_proof_url ? (
                          <a
                            href={booking.payment_proof_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline underline-offset-4"
                          >
                            Lihat bukti
                          </a>
                        ) : (
                          "Belum diunggah"
                        )}
                      </dd>
                    </div>
                  </dl>

                  {canCancel || canDispute || canRefund || canVerify ? (
                    <div className="mt-5 flex flex-wrap gap-2 border-t pt-4">
                      {canVerify ? (
                        <form action={verifyPayment}>
                          <input type="hidden" name="id" value={booking.id} />
                          <SubmitButton
                            variant="default"
                            className="min-h-11"
                            confirmMessage="Verifikasi pembayaran booking ini? Pastikan dana benar-benar sudah masuk rekening merchant."
                            pendingLabel="Memverifikasi..."
                          >
                            Verifikasi pembayaran
                          </SubmitButton>
                        </form>
                      ) : null}
                      {canDispute ? (
                        <form action={disputeBooking}>
                          <input type="hidden" name="id" value={booking.id} />
                          <SubmitButton
                            variant="outline"
                            className="min-h-11"
                            confirmMessage={`Tandai booking #${booking.id.slice(0, 8)} sebagai sengketa?`}
                            pendingLabel="Menandai..."
                          >
                            Tandai sengketa
                          </SubmitButton>
                        </form>
                      ) : null}
                      {canCancel ? (
                        <form action={cancelBooking}>
                          <input type="hidden" name="id" value={booking.id} />
                          <SubmitButton
                            variant="outline"
                            className="min-h-11 text-destructive hover:text-destructive"
                            confirmMessage={`Batalkan booking #${booking.id.slice(0, 8)} dan bebaskan slot jadwalnya?`}
                            pendingLabel="Membatalkan..."
                          >
                            Batalkan booking
                          </SubmitButton>
                        </form>
                      ) : null}
                      {canRefund ? (
                        <form action={refundBooking}>
                          <input type="hidden" name="id" value={booking.id} />
                          <SubmitButton
                            variant="destructive"
                            className="min-h-11"
                            confirmMessage={`Catat refund penuh ${formatCurrency(booking.total_amount)} untuk booking #${booking.id.slice(0, 8)}?`}
                            pendingLabel="Memproses refund..."
                          >
                            Refund penuh
                          </SubmitButton>
                        </form>
                      ) : null}
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}
