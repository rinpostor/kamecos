"use client";

import { useActionState, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";

import {
  createAvailability,
  deleteAvailability,
} from "@/app/dashboard/kameko/actions";
import { initialKamekoActionState, type KamekoActionState } from "@/app/dashboard/kameko/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";

type AvailabilityTabProps = {
  availability: Array<{
    id: string;
    slot_date: string;
    start_time: string;
    end_time: string;
    is_booked: boolean;
    note?: string | null;
  }>;
};

const DAYS_SHORT = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

function monthBounds(year: number, month: number) {
  const first = new Date(Date.UTC(year, month - 1, 1));
  return {
    label: new Intl.DateTimeFormat("id-ID", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(first),
  };
}

function buildMonthGrid(year: number, month: number) {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const mondayOffset = (first.getUTCDay() + 6) % 7;
  const start = new Date(Date.UTC(year, month - 1, 1 - mondayOffset));
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + index);
    return {
      date: date.toISOString().slice(0, 10),
      day: date.getUTCDate(),
      inMonth: date.getUTCMonth() === month - 1,
    };
  });
}

function shiftMonthString(yearMonth: string, amount: number) {
  const [year, month] = yearMonth.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1 + amount, 1));
  return date.toISOString().slice(0, 7);
}

function formatSlotDate(date: string) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

function emptyState() {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground sm:p-16">
      <div className="mb-3 size-6 opacity-50" aria-hidden="true" />
      <h3 className="mb-1 font-medium text-foreground">Belum ada jadwal ketersediaan</h3>
      <p>
        Tambahkan slot tanggal dan jam ketersediaan agar cosplayer dapat
        membooking waktu Anda.
      </p>
    </div>
  );
}

export function AvailabilityTab({ availability }: AvailabilityTabProps) {
  const [yearMonth, setYearMonth] = useState<string>(
    new Date().toISOString().slice(0, 7),
  );
  const [adding, setAdding] = useState(false);

  const [year, month] = yearMonth.split("-").map(Number);
  const bounds = monthBounds(year, month);
  const grid = buildMonthGrid(year, month);

  const slotsByDate = new Map<string, Array<typeof availability[number]>>();
  for (const slot of availability) {
    const list = slotsByDate.get(slot.slot_date) ?? [];
    list.push(slot);
    slotsByDate.set(slot.slot_date, list);
  }

  const datesWithSlots = new Set(availability.map((s) => s.slot_date));

  const [createState, createAction, createPending] = useActionState(
    createAvailability,
    initialKamekoActionState,
  );
  const [deleteState, deleteAction, deletePending] = useActionState(
    deleteAvailability,
    initialKamekoActionState,
  );

  function handleDelete(event: React.FormEvent, availabilityId: string) {
    event.preventDefault();
    if (!window.confirm("Hapus jadwal ketersediaan ini?")) return;
    const form = new FormData(event.currentTarget as HTMLFormElement);
    form.set("availabilityId", availabilityId);
    deleteAction(form);
  }

  const allSlots = availability.slice().sort((a, b) => {
    const da = `${a.slot_date}T${a.start_time}`;
    const db = `${b.slot_date}T${b.start_time}`;
    return da.localeCompare(db);
  });

  return (
    <div className="space-y-5">

      <div className="grid gap-4 sm:grid-cols-12">
        {/* Calendar panel */}
        <div className="col-span-4 sm:col-span-5 rounded-xl border bg-card p-4">
          <CardHeader>
            <CardTitle className="text-base">Kalender ketersediaan</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 p-0 pt-4">
            <div className="flex items-center justify-between gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setYearMonth(shiftMonthString(yearMonth, -1))}
                className="size-9 p-1"
                aria-label="Bulan sebelumnya"
              >
                <ChevronLeft className="size-4" />
              </Button>
              <span className="text-sm font-medium">{bounds.label}</span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setYearMonth(shiftMonthString(yearMonth, 1))}
                className="size-9 p-1"
                aria-label="Bulan berikutnya"
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>

            <div className="grid grid-cols-7 text-center text-xs text-muted-foreground mb-2">
              {DAYS_SHORT.map((day) => (
                <div key={day} className="font-medium">
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {grid.map((cell) => {
                const slotsOnDate = slotsByDate.get(cell.date) ?? [];
                const booked = slotsOnDate.some((s) => s.is_booked);
                const hasSlot = slotsOnDate.length > 0;
                return (
                  <button
                    key={cell.date}
                    onClick={() => setAdding(false)}
                    disabled={!cell.inMonth}
                    aria-label={cell.inMonth ? cell.date : undefined}
                    className={`aspect-square rounded-md text-xs ${
                      !cell.inMonth
                        ? "text-muted-foreground/40"
                        : booked
                          ? "bg-destructive/10 text-destructive border border-destructive/30"
                          : hasSlot
                            ? "bg-secondary text-secondary-foreground"
                            : "bg-background text-foreground border border-border hover:bg-muted"
                    }`}
                  >
                    {cell.day}
                  </button>
                );
              })}
            </div>

            {datesWithSlots.size > 0 && (
              <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
                <span className="w-2 h-2 rounded-full bg-destructive" />
                <span>Sudah dibooking</span>
                <Separator orientation="vertical" className="h-3" />
                <span className="w-2 h-2 rounded-full bg-secondary" />
                <span>Tersedia</span>
              </div>
            )}
          </CardContent>
        </div>

        {/* Slots list + form */}
        <div className="col-span-8 sm:col-span-7 space-y-4">
          <div className="rounded-xl border bg-card p-4">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="text-base">Daftar slot ketersediaan</CardTitle>
              {/*
                Bug: tombol ini dulu hanya dirender bila allSlots.length > 0,
                dan empty-state menggantikan SELURUH panel slot. Akibatnya kameko
                baru (0 slot) tidak punya jalan untuk menambah slot pertamanya.
                Sekarang tombol selalu ada.
              */}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setAdding(!adding)}
                className="min-h-auto px-2"
              >
                {adding ? "Batal tambah" : "Tambah slot"}
              </Button>
            </CardHeader>
            <CardContent className="space-y-3 p-0 pt-4">
              {adding ? (
                <AddSlotForm
                  pending={createPending}
                  message={createState.message}
                  status={createState.status}
                  createAction={createAction}
                  onCancel={() => setAdding(false)}
                />
              ) : null}

              {allSlots.length === 0 && !adding ? emptyState() : null}
              {allSlots.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="pb-3 text-left text-muted-foreground font-medium">Tanggal</th>
                      <th className="pb-3 text-left text-muted-foreground font-medium">Waktu</th>
                      <th className="pb-3 text-left text-muted-foreground font-medium">Status</th>
                      <th className="pb-3 text-right text-muted-foreground font-medium">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {allSlots.map((slot) => (
                      <tr key={slot.id} className="group">
                        <td className="py-4">
                          <span className="font-medium">{formatSlotDate(slot.slot_date)}</span>
                        </td>
                        <td className="py-4">
                          <span className="font-medium">
                            {String(slot.start_time).slice(0, 5)} –{" "}
                            {String(slot.end_time).slice(0, 5)} WIB
                          </span>
                          {slot.note ? (
                            <p className="mt-0.5 text-xs text-muted-foreground">{slot.note}</p>
                          ) : null}
                        </td>
                        <td className="py-4">
                          <Badge
                            variant={slot.is_booked ? "destructive" : "secondary"}
                          >
                            {slot.is_booked ? "Dibooking" : "Tersedia"}
                          </Badge>
                        </td>
                        <td className="py-4 text-right">
                          {!slot.is_booked ? (
                            <form
                              action={deleteAction}
                              onSubmit={(event) => handleDelete(event, slot.id)}
                              className="flex items-center gap-2"
                            >
                              <input type="hidden" name="availabilityId" value={slot.id} />
                              <Button
                                type="submit"
                                variant="destructive"
                                size="sm"
                                disabled={deletePending}
                                className="min-h-auto px-2.5"
                              >
                                {deletePending ? (
                                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                                ) : null}
                                Hapus
                              </Button>
                              {deleteState.message && (
                                <p className="text-xs text-destructive mt-1">
                                  {deleteState.message}
                                </p>
                              )}
                            </form>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              Tidak dapat dihapus
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              ) : null}
            </CardContent>
          </div>
        </div>
      </div>
    </div>
  );
}

function AddSlotForm({
  pending,
  message,
  status,
  createAction,
  onCancel,
}: {
  pending: boolean;
  message: string | null;
  status: KamekoActionState["status"];
  createAction: (formData: FormData) => void;
  onCancel: () => void;
}) {
  const today = new Date().toISOString().slice(0, 10);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    createAction(form);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border bg-muted/20 p-4">
      <CardHeader>
        <CardTitle className="text-base">Tambah slot ketersediaan</CardTitle>
        <CardDescription>
          Pilih tanggal dan rentang waktu ketersediaan Anda.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 p-0 pt-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="addSlotDate">Tanggal</Label>
            <Input
              id="addSlotDate"
              type="date"
              name="slotDate"
              defaultValue={today}
              min={today}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="addStartTime">Jam mulai</Label>
            <Input
              id="addStartTime"
              type="time"
              name="startTime"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="addEndTime">Jam selesai</Label>
            <Input
              id="addEndTime"
              type="time"
              name="endTime"
              required
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="addSlotNote">Keterangan (opsional)</Label>
          <Textarea
            id="addSlotNote"
            name="note"
            rows={2}
            placeholder="Contoh: Tersedia untuk sesi di lokasi kesepakatan."
          />
        </div>
        {message && (
          <p
            className={status === "error" ? "text-sm text-destructive" : "text-sm text-muted-foreground"}
            role={status === "error" ? "alert" : "status"}
          >
            {message}
          </p>
        )}
        <div className="flex items-center gap-2 pt-2">
          <Button type="submit" disabled={pending} className="min-h-11">
            {pending ? (
              <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
            ) : null}
            Simpan slot
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={onCancel} className="min-h-11">
            Batal
          </Button>
        </div>
      </CardContent>
    </form>
  );
}
