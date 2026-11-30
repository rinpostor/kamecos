import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

import { createPackage, deletePackage, updatePackage } from "./actions";
import type { AdminPackage } from "./data";
import { formatCurrency } from "./format";
import { EmptyState, Field, PanelHeading } from "./shared";
import { SubmitButton } from "./submit-button";

function PackageForm({ package: pkg, prefix }: { package?: AdminPackage; prefix: string }) {
  const fieldId = (name: string) => `${prefix}-${name}`;

  return (
    <div className="space-y-5">
      {pkg ? <input type="hidden" name="id" value={pkg.id} /> : null}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field id={fieldId("name")} label="Nama paket">
          <Input
            id={fieldId("name")}
            name="name"
            defaultValue={pkg?.name ?? ""}
            maxLength={120}
            required
            className="h-11"
          />
        </Field>
        <Field id={fieldId("slug")} label="Slug" hint="Huruf kecil, angka, dan tanda hubung.">
          <Input
            id={fieldId("slug")}
            name="slug"
            defaultValue={pkg?.slug ?? ""}
            pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
            maxLength={80}
            required
            className="h-11"
          />
        </Field>
        <Field id={fieldId("price")} label="Harga (Rp)" hint="Minimal Rp 50.000. Kosongkan untuk harga kustom.">
          <Input
            id={fieldId("price")}
            name="price"
            type="number"
            inputMode="numeric"
            min={50000}
            step={10000}
            defaultValue={pkg?.price ?? ""}
            className="h-11"
          />
        </Field>
        <Field id={fieldId("duration")} label="Label durasi">
          <Input
            id={fieldId("duration")}
            name="duration_label"
            defaultValue={pkg?.duration_label ?? ""}
            maxLength={120}
            required
            className="h-11"
          />
        </Field>
        <Field id={fieldId("photos")} label="Jumlah foto">
          <Input
            id={fieldId("photos")}
            name="photo_count"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            defaultValue={pkg?.photo_count ?? ""}
            className="h-11"
          />
        </Field>
        <Field id={fieldId("edited")} label="Foto diedit">
          <Input
            id={fieldId("edited")}
            name="edited_count"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            defaultValue={pkg?.edited_count ?? ""}
            className="h-11"
          />
        </Field>
        <Field id={fieldId("revisions")} label="Revisi gratis">
          <Input
            id={fieldId("revisions")}
            name="revisions"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            defaultValue={pkg?.revisions ?? ""}
            className="h-11"
          />
        </Field>
        <Field id={fieldId("sort")} label="Urutan tampil" hint="Angka lebih kecil tampil lebih dahulu.">
          <Input
            id={fieldId("sort")}
            name="sort_order"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            defaultValue={pkg?.sort_order ?? 0}
            required
            className="h-11"
          />
        </Field>
      </div>
      <Field id={fieldId("description")} label="Deskripsi">
        <Textarea
          id={fieldId("description")}
          name="description"
          defaultValue={pkg?.description ?? ""}
          maxLength={2000}
          rows={3}
          required
        />
      </Field>
      <Field id={fieldId("features")} label="Fitur" hint="Tulis satu fitur per baris.">
        <Textarea
          id={fieldId("features")}
          name="features"
          defaultValue={pkg?.features.join("\n") ?? ""}
          maxLength={5000}
          rows={5}
          required
        />
      </Field>
      <div className="flex min-h-11 items-center gap-3">
        <input
          id={fieldId("active")}
          name="is_active"
          value="true"
          type="checkbox"
          defaultChecked={pkg?.is_active ?? true}
          className="size-5 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        />
        <label htmlFor={fieldId("active")} className="text-sm font-medium">
          Paket aktif dan dapat dipilih
        </label>
      </div>
      <SubmitButton className="min-h-11" pendingLabel="Menyimpan paket...">
        {pkg ? "Simpan perubahan" : "Buat paket"}
      </SubmitButton>
    </div>
  );
}

export function PackagePanel({ packages }: { packages: AdminPackage[] }) {
  return (
    <section aria-labelledby="package-panel-title">
      <PanelHeading
        title="Kelola paket platform"
        description="Harga dan cakupan paket berlaku untuk seluruh kameko. Paket yang sudah dipakai booking sebaiknya dinonaktifkan, bukan dihapus."
      />

      <details className="group mb-6 rounded-xl border bg-card open:shadow-sm">
        <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-4 px-5 py-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <span id="package-panel-title">Tambah paket baru</span>
          <span className="text-muted-foreground group-open:hidden">Buka formulir</span>
          <span className="hidden text-muted-foreground group-open:inline">Tutup formulir</span>
        </summary>
        <form action={createPackage} className="border-t p-5 sm:p-6">
          <PackageForm prefix="new-package" />
        </form>
      </details>

      {packages.length === 0 ? (
        <EmptyState
          title="Belum ada paket"
          description="Buka formulir tambah paket untuk membuat paket platform pertama."
        />
      ) : (
        <div className="space-y-4">
          {packages.map((pkg) => (
            <Card key={pkg.id} className="gap-0 py-0 shadow-none">
              <CardContent className="p-5 sm:p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-semibold">{pkg.name}</h3>
                      <Badge variant={pkg.is_active ? "default" : "secondary"}>
                        {pkg.is_active ? "Aktif" : "Nonaktif"}
                      </Badge>
                    </div>
                    <p className="mt-1 break-all text-sm text-muted-foreground">
                      {pkg.slug} · Urutan {pkg.sort_order}
                    </p>
                    <p className="mt-3 font-medium">{formatCurrency(pkg.price)}</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {pkg.duration_label} · {pkg.photo_count ?? "Kustom"} foto · {pkg.edited_count ?? "Kustom"} edit · {pkg.revisions ?? 0} revisi
                    </p>
                  </div>
                  <form action={deletePackage} className="shrink-0">
                    <input type="hidden" name="id" value={pkg.id} />
                    <SubmitButton
                      variant="outline"
                      className="min-h-11 text-destructive hover:text-destructive"
                      confirmMessage={`Hapus paket ${pkg.name}? Tindakan ini tidak dapat dibatalkan.`}
                      pendingLabel="Menghapus..."
                    >
                      Hapus paket
                    </SubmitButton>
                  </form>
                </div>

                <p className="mt-4 text-sm leading-relaxed">{pkg.description}</p>
                <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                  {pkg.features.map((feature) => (
                    <li key={feature}>• {feature}</li>
                  ))}
                </ul>

                <details className="group mt-5 border-t pt-4">
                  <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                    Edit seluruh detail paket
                  </summary>
                  <form action={updatePackage} className="pt-5">
                    <PackageForm package={pkg} prefix={`package-${pkg.id}`} />
                  </form>
                </details>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}
