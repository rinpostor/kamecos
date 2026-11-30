"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import { CalendarDays, Clock, CreditCard, Loader2, QrCode } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  calcBookingFees,
  formatDateId,
  formatRupiah,
  type BookingPackageOption,
} from "@/lib/booking-shared";
import type { BookingSlotOption } from "@/lib/booking";
import { createBooking, type BookingFormState } from "@/app/booking/actions";
import { dashboardPathForRole } from "@/lib/auth/roles";

function SubmitButton({ disabled }: { disabled?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      size="lg"
      className="w-full sm:w-auto"
      disabled={pending || disabled}
    >
      {pending ? (
        <>
          <Loader2 className="size-4 animate-spin" />
          Memproses...
        </>
      ) : (
        "Lanjut ke Pembayaran QRIS"
      )}
    </Button>
  );
}

export function BookingForm({
  kamekoId,
  kamekoDbId,
  kamekoName,
  options,
  slots,
  dbReady,
  loggedIn,
  viewerRole,
  source,
}: {
  /** Ref kanonik untuk URL (seed id / handle). */
  kamekoId: string;
  /** UUID profil di DB — dipakai untuk insert bookings.kameko_id (kolom uuid). */
  kamekoDbId: string | null;
  kamekoName: string;
  options: BookingPackageOption[];
  /** Slot jadwal dari availability (tersedia + terisi untuk ditandai). */
  slots: BookingSlotOption[];
  dbReady: boolean;
  loggedIn: boolean;
  /** Peran akun yang login; hanya cosplayer yang boleh membuat booking. */
  viewerRole?: string | null;
  /** "promoted" bila form dibuka dari slot berlabel (atribusi). */
  source?: "promoted";
}) {
  const [packageId, setPackageId] = useState(options[0]?.value ?? "");
  const [slotDate, setSlotDate] = useState("");
  const [startTime, setStartTime] = useState("10:00");
  const [availabilityId, setAvailabilityId] = useState("");
  const [brief, setBrief] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("qris");
  const [result, setResult] = useState<BookingFormState | null>(null);

  const freeSlots = useMemo(() => slots.filter((s) => !s.isBooked), [slots]);
  const bookedSlots = useMemo(() => slots.filter((s) => s.isBooked), [slots]);

  function pickSlot(slot: BookingSlotOption) {
    setAvailabilityId(slot.id);
    setSlotDate(slot.slotDate);
    setStartTime(slot.startTime.slice(0, 5));
  }

  function clearSlot() {
    setAvailabilityId("");
  }

  const selected = useMemo(
    () => options.find((o) => o.value === packageId) ?? options[0],
    [options, packageId]
  );

  const totalAmount = selected?.priceNum ?? 0;
  const { serviceFee, kamekoPayout } = calcBookingFees(totalAmount);

  if (loggedIn && viewerRole && viewerRole !== "cosplayer") {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Booking hanya untuk akun cosplayer</CardTitle>
          <CardDescription>
            Kamu sedang masuk sebagai {viewerRole === "kameko" ? "fotografer (kameko)" : "admin"}.
            Booking dibuat atas nama pemesan, jadi hanya akun cosplayer yang dapat
            memesannya. Silakan masuk dengan akun cosplayer untuk memesan sesi.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 sm:flex-row">
          <Button asChild>
            <Link href={dashboardPathForRole(viewerRole)}>Buka dashboard saya</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/kameko">Jelajahi fotografer</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!loggedIn) {
    const next = encodeURIComponent(`/booking/kameko/${kamekoId}`);
    return (
      <Card>
        <CardHeader>
          <CardTitle>Login diperlukan</CardTitle>
          <CardDescription>
            Kamu perlu masuk sebagai cosplayer untuk melakukan booking ke {kamekoName}.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 sm:flex-row">
          <Button asChild>
            <Link href={`/login?next=${next}`}>Masuk</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/daftar">Daftar cosplayer</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <form
      action={async (formData) => {
        setResult(null);
        const res = await createBooking(null, formData);
        if (res) setResult(res);
      }}
      className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr] lg:items-start"
    >
      {/* bookings.kameko_id bertipe uuid: kirim UUID DB, bukan handle/seed id. */}
      <input type="hidden" name="kamekoId" value={kamekoDbId ?? ""} />
      <input type="hidden" name="packageId" value={selected?.packageId ?? ""} />
      <input type="hidden" name="packageName" value={selected?.name ?? ""} />
      <input type="hidden" name="totalAmount" value={String(totalAmount)} />
      <input type="hidden" name="dbReady" value={dbReady ? "1" : "0"} />
      <input type="hidden" name="source" value={source ?? ""} />
      {/* Slot availability yang dipilih; server tetap me-resolve ulang. */}
      <input type="hidden" name="availabilityId" value={availabilityId} />

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="size-5 text-primary" />
              Pilih paket
            </CardTitle>
            <CardDescription>Paket dan harga sesuai data fotografer.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {options.map((opt) => (
              <label
                key={opt.value}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors",
                  packageId === opt.value
                    ? "border-primary bg-gradient-to-r from-white to-blue-50"
                    : "hover:border-primary/40"
                )}
              >
                <input
                  type="radio"
                  name="packageChoice"
                  value={opt.value}
                  checked={packageId === opt.value}
                  onChange={() => setPackageId(opt.value)}
                  className="mt-1"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">{opt.name}</p>
                    <p className="font-semibold text-primary">
                      {opt.priceNum > 0 ? formatRupiah(opt.priceNum) : opt.priceLabel}
                    </p>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{opt.description}</p>
                  {opt.features.length > 0 ? (
                    <p className="mt-2 text-xs text-muted-foreground">
                      {opt.features.join(" • ")}
                    </p>
                  ) : null}
                </div>
              </label>
            ))}
            {!dbReady ? (
              <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                Data paket belum tersinkron ke database, jadi booking belum bisa diproses.
                Coba muat ulang halaman beberapa saat lagi.
              </p>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarDays className="size-5 text-primary" />
              Jadwal & brief
            </CardTitle>
            <CardDescription>Tentukan tanggal dan waktu sesi. Lokasi dan konsep detail diskusikan via obrolan dengan fotografer setelah pembayaran.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {slots.length > 0 ? (
              <div className="space-y-2">
                <Label>Slot tersedia dari fotografer</Label>
                <div className="flex flex-wrap gap-2">
                  {freeSlots.map((slot) => (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => pickSlot(slot)}
                      className={cn(
                        "rounded-lg border px-3 py-2 text-left text-xs transition-colors",
                        availabilityId === slot.id
                          ? "border-primary bg-gradient-to-r from-white to-blue-50"
                          : "hover:border-primary/40"
                      )}
                    >
                      <span className="block font-medium">{formatDateId(slot.slotDate)}</span>
                      <span className="text-muted-foreground">{slot.startTime.slice(0, 5)} WIB</span>
                      {slot.note ? (
                        <span className="block text-muted-foreground">{slot.note}</span>
                      ) : null}
                    </button>
                  ))}
                  {freeSlots.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Semua slot terdaftar sudah terisi. Kamu tetap bisa mengajukan jadwal lain di bawah.
                    </p>
                  ) : null}
                </div>
                {bookedSlots.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {bookedSlots.map((slot) => (
                      <span
                        key={slot.id}
                        className="cursor-not-allowed rounded-lg border border-dashed px-3 py-2 text-xs opacity-60"
                        title="Slot ini sudah dibooking"
                      >
                        <span className="block font-medium line-through">
                          {formatDateId(slot.slotDate)}
                        </span>
                        <span className="text-muted-foreground">
                          {slot.startTime.slice(0, 5)} WIB · terisi
                        </span>
                      </span>
                    ))}
                  </div>
                ) : null}
                {availabilityId ? (
                  <button
                    type="button"
                    onClick={clearSlot}
                    className="text-xs text-muted-foreground underline underline-offset-2"
                  >
                    Lepas pilihan slot, atur jadwal manual
                  </button>
                ) : null}
              </div>
            ) : null}
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2 sm:col-span-1">
                <Label htmlFor="slotDate">Tanggal</Label>
                <Input
                  id="slotDate"
                  name="slotDate"
                  type="date"
                  required
                  value={slotDate}
                  onChange={(e) => { clearSlot(); setSlotDate(e.target.value); }}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="startTime" className="flex items-center gap-1">
                  <Clock className="size-3.5" /> Mulai
                </Label>
                <Input
                  id="startTime"
                  name="startTime"
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => { clearSlot(); setStartTime(e.target.value); }}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="brief">Catatan awal (opsional)</Label>
              <Textarea
                id="brief"
                name="brief"
                placeholder="Catatan awal yang ingin disampaikan ke fotografer. Detail lokasi dan konsep disesuaikan nanti via obrolan setelah pembayaran."
                value={brief}
                onChange={(e) => setBrief(e.target.value)}
                rows={4}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <QrCode className="size-5 text-primary" />
              Metode pembayaran
            </CardTitle>
            <CardDescription>
              Bayar penuh lewat QRIS dinamis. Setelah booking dibuat, kamu akan diarahkan ke halaman
              pembayaran untuk memindai QR.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <input type="hidden" name="paymentMethod" value="qris" />
            <div className="flex items-start gap-3 rounded-xl border border-primary bg-gradient-to-r from-white to-blue-50 p-4">
              <QrCode className="mt-0.5 size-5 shrink-0 text-primary" />
              <div>
                <p className="font-medium">QRIS Dinamis</p>
                <p className="text-sm text-muted-foreground">
                  Nominal sudah dikunci di dalam QR. Pindai dengan aplikasi pembayaran apa pun
                  (GoPay, DANA, OVO, m-banking) lalu tekan konfirmasi. Status pembayaran diubah
                  admin setelah verifikasi transfer.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="lg:sticky lg:top-24">
        <CardHeader>
          <CardTitle>Ringkasan</CardTitle>
          <CardDescription>Pembayaran penuh di awal (full-pay).</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">Fotografer</span>
              <span className="font-medium text-right">{kamekoName}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">Paket</span>
              <span className="font-medium text-right">{selected?.name ?? "-"}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">Tanggal</span>
              <span className="font-medium text-right">{slotDate || "-"}</span>
            </div>
            <div className="border-t pt-2" />
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">Total</span>
              <span className="font-semibold text-right">
                {totalAmount > 0 ? formatRupiah(totalAmount) : "-"}
              </span>
            </div>
            <div className="flex justify-between gap-4 text-xs">
              <span className="text-muted-foreground">Biaya layanan (5%)</span>
              <span>{totalAmount > 0 ? formatRupiah(serviceFee) : "-"}</span>
            </div>
            <div className="flex justify-between gap-4 text-xs">
              <span className="text-muted-foreground">Payout fotografer</span>
              <span>{totalAmount > 0 ? formatRupiah(kamekoPayout) : "-"}</span>
            </div>
          </div>

          {result && !result.ok ? (
            <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              {result.message ?? "Gagal membuat booking."}
            </p>
          ) : null}

          <SubmitButton disabled={!dbReady || totalAmount <= 0 || !slotDate} />

          <p className="text-xs text-muted-foreground">
            Dengan melanjutkan, kamu akan diarahkan ke halaman pembayaran QRIS. Status awal
            booking: <strong>Menunggu konfirmasi</strong>, status pembayaran:{" "}
            <strong>Menunggu pembayaran</strong>.
          </p>
        </CardContent>
      </Card>
    </form>
  );
}
