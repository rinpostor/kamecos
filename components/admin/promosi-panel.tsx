"use client";

import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

import { updateCosplayerPromotion, updateKamekoPromotion } from "@/app/admin/actions";
import { formatDateTime, toWibDateTimeInput } from "@/app/admin/format";
import { EmptyState, Field, PanelHeading } from "@/app/admin/shared";
import { SubmitButton } from "@/app/admin/submit-button";
import { clickThroughRate } from "@/lib/promotion-shared";

type PromosiKameko = {
  id: string;
  full_name: string;
  handle: string | null;
  city: string | null;
  is_verified: boolean;
  rating_avg: number;
  rating_count: number;
  promoted_until: string | null;
  promoted_since: string | null;
  promoted_scope: string;
  created_at: string;
  metrics: {
    impressions: number;
    profileClicks: number;
    bookingsStarted: number;
    bookingsPaid: number;
    days: number;
    activeUntil: string | null;
    active: boolean;
  };
  isActive: boolean;
};

type PromosiCosplayer = {
  id: string;
  full_name: string;
  handle: string | null;
  city: string | null;
  is_verified: boolean;
  promoted_until: string | null;
  promoted_since: string | null;
  promoted_scope: string;
  isActive: boolean;
};

type PromosiVariant = "default" | "secondary" | "destructive";

function promosiStatus(k: PromosiKameko) {
  if (!k.promoted_until || new Date(k.promoted_until).getTime() <= Date.now()) {
    return { label: "Tidak aktif", variant: "secondary" as PromosiVariant };
  }
  return k.isActive ? { label: "Aktif", variant: "default" as PromosiVariant } : { label: "Kedaluwarsa", variant: "destructive" as PromosiVariant };
}

function kualitasStatus(k: PromosiKameko) {
  const terpenuhi = k.is_verified && k.rating_count >= 1;
  return {
    label: terpenuhi ? "Lolos gerbang" : "Belum lolos",
    variant: (terpenuhi ? "default" : "destructive") as PromosiVariant,
  };
}

export function PromosiPanel({
  kamekos = [],
  cosplayers = [],
  error,
}: {
  kamekos?: PromosiKameko[];
  cosplayers?: PromosiCosplayer[];
  error: string | null;
}) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [pendingCosplayerId, setPendingCosplayerId] = useState<string | null>(null);

  if (error) {
    return (
      <section>
        <PanelHeading title="Manajemen Promosi Kameko" description="Kelola penempatan berlabel dan metrik atribusi ROI per kameko." />
        <div className="rounded-md border border-destructive/40 bg-destructive/10 p-4">
          <p className="text-sm text-destructive">Gagal memuat data promosi: {error}</p>
        </div>
      </section>
    );
  }

  return (
    <section>
      <PanelHeading
        title="Manajemen promosi kameko"
        description="Kelola penempatan berlabel dan lihat metrik atribusi ROI (impresi → klik → booking dibayar) per kameko."
      />

      {kamekos.length === 0 ? (
        <EmptyState
          title="Belum ada kameko"
          description="Profil dengan peran kameko akan muncul di sini setelah pengguna mendaftar."
        />
      ) : (
        <div className="space-y-3">
          {kamekos.map((k) => {
            const status = promosiStatus(k);
            const kualitas = kualitasStatus(k);
            const ctr = clickThroughRate(k.metrics);
            const isEditing = pendingId === k.id;
            const expiryId = `promo-expiry-${k.id}`;

            return (
              <Card key={k.id} className="gap-0 py-0 shadow-none">
                <CardContent className="p-5 sm:p-6">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="break-words text-lg font-semibold">{k.full_name}</h3>
                        <Badge variant={k.is_verified ? "default" : "secondary"}>
                          {k.is_verified ? "Terverifikasi" : "Belum diverifikasi"}
                        </Badge>
                        <Badge variant={status.variant}>{status.label}</Badge>
                        <Badge variant={kualitas.variant}>{kualitas.label}</Badge>
                      </div>
                      <p className="mt-1 break-all text-sm text-muted-foreground">
                        @{k.handle} · {k.city ?? "Kota belum diisi"}
                      </p>
                      <p className="mt-2 text-sm text-muted-foreground">
                        Rating {k.rating_avg.toFixed(1)} dari {k.rating_count} ulasan
                      </p>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                      <div className="flex flex-col gap-1 sm:flex-row sm:items-center">
                        <span className="text-xs text-muted-foreground">Impresi</span>
                        <span className="text-sm font-medium">{k.metrics.impressions.toLocaleString("id-ID")}</span>
                      </div>
                      <div className="flex flex-col gap-1 sm:flex-row sm:items-center">
                        <span className="text-xs text-muted-foreground">Klik profil</span>
                        <span className="text-sm font-medium">{k.metrics.profileClicks.toLocaleString("id-ID")}</span>
                      </div>
                      <div className="flex flex-col gap-1 sm:flex-row sm:items-center">
                        <span className="text-xs text-muted-foreground">CTR</span>
                        <span className="text-sm font-medium">{ctr.toFixed(1)}%</span>
                      </div>
                      <div className="flex flex-col gap-1 sm:flex-row sm:items-center">
                        <span className="text-xs text-muted-foreground">Booking dibayar</span>
                        <span className="text-sm font-medium">{k.metrics.bookingsPaid}</span>
                      </div>
                    </div>
                  </div>

                  <div className="border-t pt-4">
                    <h4 className="text-sm font-medium">
                      {k.isActive ? "Nonaktifkan promosi" : "Aktifkan promosi (pilot)"}
                    </h4>
                    {isEditing ? (
                      <form action={updateKamekoPromotion} className="mt-3 space-y-3">
                        <input type="hidden" name="id" value={k.id} />
                        <input type="hidden" name="promoted" value="true" />
                        <Field id={expiryId} label="Aktif sampai (WIB)">
                          <Input
                            id={expiryId}
                            type="datetime-local"
                            name="promoted_until"
                            defaultValue={k.promoted_until ? toWibDateTimeInput(k.promoted_until) : ""}
                            required
                            className="h-11"
                          />
                        </Field>
                        <div className="flex items-center gap-2">
                          <SubmitButton
                            variant="default"
                            className="min-h-11 w-full sm:w-auto"
                            pendingLabel="Mengaktifkan..."
                          >
                            Aktifkan promosi
                          </SubmitButton>
                          <button
                            type="button"
                            onClick={() => setPendingId(null)}
                            className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
                          >
                            Batal
                          </button>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Label Dipromosikan tampil di beranda, jelajah, dan profil tanpa mengubah urutan organik.
                        </p>
                      </form>
                    ) : k.isActive ? (
                      <form action={updateKamekoPromotion} className="mt-3">
                        <input type="hidden" name="id" value={k.id} />
                        <input type="hidden" name="promoted" value="false" />
                        <SubmitButton
                          variant="outline"
                          className="min-h-11 w-full sm:w-auto"
                          pendingLabel="Menonaktifkan..."
                        >
                          Matikan promosi
                        </SubmitButton>
                      </form>
                    ) : (
                      <div className="mt-3 flex items-center gap-2">
                        <button
                          onClick={() => setPendingId(k.id)}
                          className="text-sm font-medium hover:underline"
                        >
                          Aktifkan promosi
                        </button>
                      </div>
                    )}
                  </div>

                  {k.promoted_until && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      Kedaluwarsa: {formatDateTime(k.promoted_until)} · Mulai:{k.promoted_since ? ` ${formatDateTime(k.promoted_since)}` : "-"}
                    </p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <div className="mt-12 border-t pt-10">
        <PanelHeading
          title="Manajemen Promosi Cosplayer"
          description="Aktifkan label Dipromosikan pada kartu dan profil cosplayer selama masa promosi masih berlaku."
        />

        {cosplayers.length === 0 ? (
          <EmptyState
            title="Belum ada cosplayer"
            description="Data cosplayer akan muncul di sini setelah ada akun cosplayer terdaftar."
          />
        ) : (
          <div className="space-y-4">
            {cosplayers.map((c) => {
              const isEditing = pendingCosplayerId === c.id;
              return (
                <Card key={c.id}>
                  <CardContent className="space-y-4 p-4 sm:p-6">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium text-foreground">{c.full_name}</p>
                          <Badge variant={c.isActive ? "default" : "outline"}>
                            {c.isActive ? "Dipromosikan" : "Organik"}
                          </Badge>
                          <Badge variant={c.is_verified ? "default" : "outline"}>
                            {c.is_verified ? "Terverifikasi" : "Belum verifikasi"}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          @{c.handle ?? "-"} · {c.city ?? "-"}
                        </p>
                      </div>

                      {!isEditing ? (
                        <button
                          type="button"
                          onClick={() => setPendingCosplayerId(c.id)}
                          className="min-h-11 rounded-md border border-input px-4 text-sm font-medium hover:bg-muted"
                        >
                          {c.isActive ? "Ubah / Matikan" : "Aktifkan promosi"}
                        </button>
                      ) : null}
                    </div>

                    <div className="border-t pt-4">
                      {isEditing ? (
                        <form action={updateCosplayerPromotion} className="space-y-3">
                          <input type="hidden" name="id" value={c.id} />
                          <input type="hidden" name="promoted" value={c.isActive ? "false" : "true"} />
                          {!c.isActive ? (
                            <>
                              <Field
                                id={`cosplayer-until-${c.id}`}
                                label="Masa promosi sampai (WIB)"
                                hint="Pilih tanggal dan jam berakhirnya promosi."
                              >
                                <Input
                                  id={`cosplayer-until-${c.id}`}
                                  name="promoted_until"
                                  type="datetime-local"
                                  defaultValue={toWibDateTimeInput(c.promoted_until)}
                                  className="h-11"
                                />
                              </Field>
                              <div className="flex flex-wrap items-center gap-2">
                                <SubmitButton
                                  size="sm"
                                  className="min-h-11 w-full sm:w-auto"
                                  pendingLabel="Mengaktifkan..."
                                >
                                  Aktifkan promosi
                                </SubmitButton>
                                <button
                                  type="button"
                                  onClick={() => setPendingCosplayerId(null)}
                                  className="min-h-11 text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
                                >
                                  Batal
                                </button>
                              </div>
                              <p className="text-xs text-muted-foreground">
                                Label Dipromosikan tampil di beranda, jelajah, dan profil selama masa aktif masih berlaku.
                              </p>
                            </>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2">
                              <SubmitButton
                                variant="destructive"
                                size="sm"
                                className="min-h-11 w-full sm:w-auto"
                                pendingLabel="Menonaktifkan..."
                              >
                                Matikan promosi
                              </SubmitButton>
                              <button
                                type="button"
                                onClick={() => setPendingCosplayerId(null)}
                                className="min-h-11 text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
                              >
                                Batal
                              </button>
                            </div>
                          )}
                        </form>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          Berlaku sampai:{" "}
                          {c.promoted_until ? formatDateTime(c.promoted_until) : "-"}
                          {c.promoted_since ? ` · Mulai: ${formatDateTime(c.promoted_since)}` : ""}
                        </p>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
