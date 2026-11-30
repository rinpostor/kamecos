"use client";

import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import {
  updateCosplayerPromotionPlan,
  updateKamekoPromotionPlan,
} from "@/app/admin/actions";
import { formatCurrency } from "@/app/admin/format";
import { EmptyState, Field, PanelHeading } from "@/app/admin/shared";
import type { PromotionPlan } from "@/app/admin/data";

type PlanVariant = "kameko" | "cosplayer";

type PromotionPlanRow = PromotionPlan & {
  variant: PlanVariant;
};

function planTitle(variant: PlanVariant) {
  return variant === "kameko" ? "Promosi Kameko (Fotografer)" : "Promosi Cosplayer";
}

function PlanForm({
  plan,
  action,
}: {
  plan: PromotionPlanRow;
  action: (formData: FormData) => Promise<void>;
}) {
  const fieldId = (name: string) => `promo-${plan.variant}-${plan.id}-${name}`;

  return (
    <form className="space-y-5">
      <input type="hidden" name="id" value={plan.id} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field id={fieldId("name")} label="Nama rencana">
          <Input
            id={fieldId("name")}
            name="name"
            defaultValue={plan.name}
            maxLength={120}
            required
            className="h-11"
          />
        </Field>
        <Field id={fieldId("duration")} label="Durasi (hari)">
          <Input
            id={fieldId("duration")}
            name="duration_days"
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            defaultValue={String(plan.duration_days)}
            required
            className="h-11"
          />
        </Field>
        <Field id={fieldId("price")} label="Harga (Rp)" hint="Masukkan dalam rupiah, mis. 5000 untuk Rp 5.000.">
          <Input
            id={fieldId("price")}
            name="price_cents"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            defaultValue={String(Math.round(plan.price_cents / 100))}
            required
            className="h-11"
          />
        </Field>
        <Field id={fieldId("sort")} label="Urutan tampil">
          <Input
            id={fieldId("sort")}
            name="sort_order"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            defaultValue={String(plan.sort_order ?? 0)}
            required
            className="h-11"
          />
        </Field>
        <Field id={fieldId("active")} label="Aktif">
          <div className="flex min-h-11 items-center gap-3">
            <input
              id={fieldId("active")}
              name="is_active"
              value="true"
              type="checkbox"
              defaultChecked={plan.is_active}
              className="size-5 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            />
            <Label htmlFor={fieldId("active")} className="text-sm font-medium">
              Rencana aktif dan dapat dibeli
            </Label>
          </div>
        </Field>
      </div>
      <Field id={fieldId("description")} label="Deskripsi">
        <Textarea
          id={fieldId("description")}
          name="description"
          defaultValue={plan.description ?? ""}
          maxLength={2000}
          rows={3}
        />
      </Field>
      <div className="flex min-h-11 items-center gap-3">
        <Button
          type="submit"
          formAction={action}
          className="min-h-11 w-full sm:w-auto"
        >
          Simpan perubahan
        </Button>
      </div>
    </form>
  );
}

export function PromotionPlansPanel({
  kamekoPlans,
  cosplayerPlans,
}: {
  kamekoPlans: PromotionPlan[];
  cosplayerPlans: PromotionPlan[];
}) {
  const [editingId, setEditingId] = useState<string | null>(null);

  const rows = [
    ...kamekoPlans.map((p) => ({ ...p, variant: "kameko" as const })),
    ...cosplayerPlans.map((p) => ({ ...p, variant: "cosplayer" as const })),
  ];

  return (
    <section aria-labelledby="promotion-plans-title">
      <PanelHeading
        title="Kelola paket & harga promosi"
        description="
          Ubah harga, durasi, dan status aktif rencana promosi kameko (fotografer) serta cosplayer.
          Perubahan hanya berlaku untuk pesanan baru; pembelian yang sudah aktif tidak terpengaruh.
        "
      />

      {rows.length === 0 ? (
        <EmptyState
          title="Belum ada rencana promosi"
          description="Rencana promosi akan tersedia setelah data awal dimuat ke database."
        />
      ) : (
        <div className="space-y-4">
          {rows.map((plan) => {
            const isEditing = editingId === plan.id;
            const action =
              plan.variant === "kameko" ? updateKamekoPromotionPlan : updateCosplayerPromotionPlan;
            return (
              <Card key={`${plan.variant}-${plan.id}`} className="gap-0 py-0 shadow-none">
                <CardContent className="p-5 sm:p-6">
                  {isEditing ? (
                    <PlanForm plan={plan} action={action} />
                  ) : (
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-lg font-semibold">{plan.name}</h3>
                          <Badge variant={plan.is_active ? "default" : "secondary"}>
                            {plan.is_active ? "Aktif" : "Nonaktif"}
                          </Badge>
                          <Badge variant="outline">{planTitle(plan.variant)}</Badge>
                        </div>
                        <p className="mt-1 break-all text-sm text-muted-foreground">
                          {plan.description ?? "-"}
                        </p>
                        <p className="mt-3 font-medium">
                          {formatCurrency(Math.round(plan.price_cents / 100))}
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {plan.duration_days} hari · urutan {plan.sort_order}
                        </p>
                      </div>
                      <div className="flex items-end gap-2 sm:flex-row">
                        <button
                          onClick={() => setEditingId(plan.id)}
                          className="text-sm font-medium hover:underline"
                        >
                          Ubah rencana
                        </button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}
