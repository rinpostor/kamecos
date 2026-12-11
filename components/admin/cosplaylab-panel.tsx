"use client";

import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

import {
  confirmTopup,
  createCosplayStyle,
  deleteCosplayStyle,
  deleteGeneration,
  markGenerationFailed,
  toggleCosplayStyle,
  topupCredit,
  updateCosplayStyle,
} from "@/app/admin/actions";
import {
  EmptyState,
  Field,
  PanelHeading,
} from "@/app/admin/shared";
import { SubmitButton } from "@/app/admin/submit-button";
import { formatCurrency } from "@/app/admin/format";

/* ------------------------------------------------------------------ */
/* Tipe asumsi (disesuaikan dengan skema aktual migrasi 0023)         */
/* ------------------------------------------------------------------ */

type CosplayStyle = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  prompt_template: string;
  negative_prompt: string | null;
  credit_cost: number;
  is_active: boolean;
  sort_order: number;
  preview_image_path: string | null;
  created_at: string;
};

type CosplayGeneration = {
  id: string;
  user_id: string;
  style_id: string | null;
  status: string;
  input_image_path: string | null;
  output_image_path: string | null;
  credit_cost: number;
  created_at: string;
  user_name?: string | null;
};

type CreditLedgerRow = {
  id: string;
  user_id: string;
  kind: string;
  amount: number;
  reference: string | null;
  created_at: string;
};

type CosplayTopupHistory = {
  id: string;
  user_id: string;
  reference: string;
  credit_amount: number;
  amount_rupiah: number | null;
  paid_at: string;
  user_name: string | null;
};

type CosplayTopup = {
  id: string;
  user_id: string;
  package_id: string | null;
  amount_rupiah: number;
  credit_amount: number;
  reference: string;
  status: string;
  created_at: string;
  paid_at: string | null;
  user_name?: string | null;
};

/* ------------------------------------------------------------------ */
/* Utility                                                             */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* Panel 1: Katalog Gaya (CRUD)                                        */
/* ------------------------------------------------------------------ */

function StyleForm({ style }: { style?: CosplayStyle }) {
  return (
    <form
      action={style ? updateCosplayStyle : createCosplayStyle}
      className="space-y-5 border p-5 rounded-lg bg-card"
    >
      {style ? <input type="hidden" name="id" value={style.id} /> : null}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field id="style-slug" label="Slug" hint="Huruf kecil, angka, dan tanda hubung.">
          <Input
            id="style-slug"
            name="slug"
            defaultValue={style?.slug ?? ""}
            pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
            maxLength={80}
            required
            className="h-11"
          />
        </Field>
        <Field id="style-name" label="Nama gaya">
          <Input
            id="style-name"
            name="name"
            defaultValue={style?.name ?? ""}
            maxLength={120}
            required
            className="h-11"
          />
        </Field>
        <Field id="style-cost" label="Biaya kredit (Rp)" hint="Rentang Rp 2.000–Rp 5.000 per generate.">
          <Input
            id="style-cost"
            name="credit_cost"
            type="number"
            inputMode="numeric"
            min={2000}
            max={5000}
            step={500}
            defaultValue={String(style?.credit_cost ?? 3000)}
            required
            className="h-11"
          />
        </Field>
        <Field id="style-sort" label="Urutan tampil">
          <Input
            id="style-sort"
            name="sort_order"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            defaultValue={String(style?.sort_order ?? 0)}
            required
            className="h-11"
          />
        </Field>
        <Field id="style-active" label="Aktif untuk user">
          <div className="flex items-center gap-2">
            <input
              id="style-active"
              name="is_active"
              value="true"
              type="checkbox"
              defaultChecked={style?.is_active ?? true}
              className="size-5 shrink-0 accent-primary"
            />
            <label htmlFor="style-active" className="text-sm font-medium">
              Tampilkan di katalog user
            </label>
          </div>
        </Field>
      </div>
      <Field id="style-desc" label="Deskripsi">
        <Textarea
          id="style-desc"
          name="description"
          defaultValue={style?.description ?? ""}
          rows={2}
          className="h-24"
        />
      </Field>
      <Field id="style-prompt" label="Prompt template" hint="Gunakan {subject} untuk subjek user.">
        <Textarea
          id="style-prompt"
          name="prompt_template"
          defaultValue={style?.prompt_template ?? ""}
          rows={4}
          required
          className="h-32"
        />
      </Field>
      <Field id="style-negative" label="Negative prompt">
        <Textarea
          id="style-negative"
          name="negative_prompt"
          defaultValue={style?.negative_prompt ?? ""}
          rows={3}
          className="h-24"
        />
      </Field>
      <Field id="style-preview" label="Path pratinjau (bucket cosplay-gen)">
        <Input
          id="style-preview"
          name="preview_image_path"
          defaultValue={style?.preview_image_path ?? ""}
          placeholder="cosplay-gen/styles/anime-fantasy/preview.png"
          className="h-11"
        />
      </Field>
      <SubmitButton className="min-h-11" pendingLabel="Menyimpan gaya...">
        {style ? "Simpan perubahan" : "Buat gaya"}
      </SubmitButton>
    </form>
  );
}

export function StyleCatalogPanel({ styles }: { styles: CosplayStyle[] }) {
  const [editing, setEditing] = useState<string | null>(null);

  return (
    <section>
      <PanelHeading
        title="Katalog gaya cosplay"
        description="Kelola gaya yang tersedia untuk cosplayer. Gaya nonaktif tidak tampil untuk user."
      />

      <details className="group mb-6 rounded-xl border bg-card open:shadow-sm">
        <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-4 px-5 py-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <span>Tambah gaya baru</span>
          <span className="text-muted-foreground group-open:hidden">Buka formulir</span>
          <span className="hidden text-muted-foreground group-open:inline">Tutup formulir</span>
        </summary>
        <StyleForm />
      </details>

      {styles.length === 0 ? (
        <EmptyState
          title="Belum ada gaya"
          description="Tambah gaya cosplay lewat formulir di atas."
        />
      ) : (
        <div className="space-y-3">
          {styles.map((s) => {
            const isEditing = editing === s.id;
            return (
              <Card key={s.id} className="gap-0 py-0 shadow-none">
                <CardContent className="p-5 sm:p-6">
                  {isEditing ? (
                    <StyleForm style={s} />
                  ) : (
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <h3 className="text-lg font-semibold">{s.name}</h3>
                        <p className="mt-1 break-all text-sm text-muted-foreground">
                          {s.slug} · {formatCurrency(s.credit_cost)} per generate · Urutan {s.sort_order}
                        </p>
                        {s.description && (
                          <p className="mt-2 text-sm text-muted-foreground line-clamp-2">{s.description}</p>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Badge variant={s.is_active ? "default" : "secondary"}>
                          {s.is_active ? "Aktif" : "Nonaktif"}
                        </Badge>
                        <button
                          onClick={() => setEditing(s.id)}
                          className="text-sm font-medium hover:underline"
                        >
                          Edit
                        </button>
                        <form action={toggleCosplayStyle} className="inline">
                          <input type="hidden" name="id" value={s.id} />
                          <input type="hidden" name="is_active" value={String(!s.is_active)} />
                          <SubmitButton
                            variant={s.is_active ? "outline" : "default"}
                            className="min-h-11 h-9 px-3 text-xs"
                            pendingLabel={s.is_active ? "Nonaktifkan..." : "Aktifkan..."}
                          >
                            {s.is_active ? "Nonaktifkan" : "Aktifkan"}
                          </SubmitButton>
                        </form>
                        <form action={deleteCosplayStyle}>
                          <input type="hidden" name="id" value={s.id} />
                          <SubmitButton
                            variant="outline"
                            className="min-h-11 h-9 px-3 text-xs text-destructive hover:text-destructive"
                            confirmMessage={`Hapus gaya "${s.name}"?`}
                            pendingLabel="Menghapus..."
                          >
                            Hapus
                          </SubmitButton>
                        </form>
                      </div>
                    </div>
                  )}
                  {isEditing && (
                    <div className="mt-3 flex items-center gap-2">
                      <button
                        onClick={() => setEditing(null)}
                        className="text-sm text-muted-foreground hover:text-foreground"
                      >
                        Batal
                      </button>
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

/* ------------------------------------------------------------------ */
/* Panel 2: Moderasi Generasi                                          */
/* ------------------------------------------------------------------ */

function formatGenDate(value: string) {
  return new Date(value).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" });
}

export function GenerationModerationPanel({ generations }: { generations: CosplayGeneration[] }) {
  return (
    <section>
      <PanelHeading
        title="Moderasi generasi cosplay"
        description="Lihat seluruh generasi lintas user. Tandai failed untuk mengembalikan kredit bila perlu."
      />

      {generations.length === 0 ? (
        <EmptyState
          title="Belum ada generasi"
          description="Hasil generate cosplay akan muncul di sini setelah cosplayer mulai menggunakan fitur."
        />
      ) : (
        <div className="overflow-x-auto border rounded-lg">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="p-3">ID</th>
                <th className="p-3">User</th>
                <th className="p-3">Gaya</th>
                <th className="p-3">Status</th>
                <th className="p-3">Biaya kredit</th>
                <th className="p-3">Dibuat</th>
                <th className="p-3">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {generations.map((g) => {
                const canFail = g.status !== "failed" && g.status !== "refunded";
                const variant = g.status === "succeeded" ? "default" : g.status === "failed" ? "destructive" : "secondary";
                return (
                  <tr key={g.id} className="border-b">
                    <td className="p-3 font-mono">{g.id.slice(0, 8)}</td>
                    <td className="p-3">{g.user_name ?? g.user_id.slice(0, 8)}</td>
                    <td className="p-3">{g.style_id ? g.style_id.slice(0, 8) : "-"}</td>
                    <td className="p-3">
                      <Badge variant={variant}>{g.status}</Badge>
                    </td>
                    <td className="p-3">{formatCurrency(g.credit_cost)}</td>
                    <td className="p-3">{formatGenDate(g.created_at)}</td>
                    <td className="p-3">
                      {canFail && (
                        <form action={markGenerationFailed} className="inline-flex items-center gap-2">
                          <input type="hidden" name="id" value={g.id} />
                          <SubmitButton
                            variant="destructive"
                            className="min-h-11 h-9 px-3 text-xs"
                            confirmMessage={`Tandai generation ini gagal dan refund kredit ${formatCurrency(
                              g.credit_cost
                            )} ke user?`}
                            pendingLabel="Memproses..."
                          >
                            Tandai gagal + refund
                          </SubmitButton>
                        </form>
                      )}
                      <form action={deleteGeneration} className="inline-flex items-center gap-2">
                        <input type="hidden" name="id" value={g.id} />
                        <SubmitButton
                          variant="outline"
                          className="min-h-11 h-9 px-3 text-xs text-destructive hover:text-destructive"
                          confirmMessage={`Hapus generation ${g.id.slice(0, 8)}?`}
                          pendingLabel="Menghapus..."
                        >
                          Hapus
                        </SubmitButton>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Panel 3: Kredit Pengguna                                            */
/* ------------------------------------------------------------------ */

type UserCredit = {
  id: string;
  name: string;
  email: string | null;
  balance: number;
  ledger: CreditLedgerRow[];
};

function TopupForm({ user }: { user: UserCredit }) {
  return (
    <form action={topupCredit} className="space-y-3 border p-4 rounded-lg bg-card">
      <input type="hidden" name="user_id" value={user.id} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id={`topup-amount-${user.id}`} label="Jumlah kredit (Rp)">
          <Input
            id={`topup-amount-${user.id}`}
            name="amount"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            required
            className="h-11"
          />
        </Field>
        <Field id={`topup-ref-${user.id}`} label="Referensi (unik)">
          <Input
            id={`topup-ref-${user.id}`}
            name="reference"
            placeholder="mis. TOPUP-MANUAL-20261123-001"
            required
            className="h-11"
          />
        </Field>
      </div>
      <SubmitButton className="min-h-11" pendingLabel="Menambahkan...">
        Topup saldo
      </SubmitButton>
    </form>
  );
}

export function CreditPanel({ users }: { users: UserCredit[] }) {
  const [topupOpen, setTopupOpen] = useState<string | null>(null);

  return (
    <section>
      <PanelHeading
        title="Kredit pengguna cosplay"
        description="Lihat saldo dan riwayat ledger per user. Topup manual untuk transfer pengguna (ganti payment gateway tahap awal)."
      />

      {users.length === 0 ? (
        <EmptyState
          title="Belum ada data kredit"
          description="Data kredit muncul setelah pengguna pertama kali generate atau topup."
        />
      ) : (
        <div className="space-y-3">
          {users.map((u) => {
            const isOpen = topupOpen === u.id;
            return (
              <Card key={u.id} className="gap-0 py-0 shadow-none">
                <CardContent className="p-5 sm:p-6">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <h3 className="text-lg font-semibold">{u.name}</h3>
                      <p className="mt-1 text-sm text-muted-foreground">{u.email ?? "-"}</p>
                      <p className="mt-2 text-lg font-semibold">
                        Saldo: {formatCurrency(u.balance)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => setTopupOpen(isOpen ? null : u.id)}
                        className="text-sm font-medium hover:underline"
                      >
                        {isOpen ? "Sembunyikan topup" : "Topup saldo"}
                      </button>
                    </div>
                  </div>
                  {isOpen && <TopupForm user={u} />}
                  <div className="mt-3 overflow-x-auto border rounded-lg">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b text-left text-muted-foreground">
                          <th className="p-3">Jenis</th>
                          <th className="p-3">Jumlah</th>
                          <th className="p-3">Referensi</th>
                          <th className="p-3">Dibuat</th>
                        </tr>
                      </thead>
                      <tbody>
                        {u.ledger.length === 0 ? (
                          <tr>
                            <td className="p-3 text-muted-foreground" colSpan={4}>
                              Belum ada transaksi
                            </td>
                          </tr>
                        ) : (
                          u.ledger.map((l) => (
                            <tr key={l.id} className="border-b">
                              <td className="p-3">{l.kind}</td>
                              <td className="p-3">{l.amount >= 0 ? "+" : ""}{formatCurrency(l.amount)}</td>
                              <td className="p-3 font-mono">{l.reference ?? "-"}</td>
                              <td className="p-3">{formatGenDate(l.created_at)}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Panel: Konfirmasi Topup QRIS                                        */
/* ------------------------------------------------------------------ */

export function TopupConfirmationPanel({ topups }: { topups?: CosplayTopup[] }) {
  const pendingTopups = topups?.filter((t) => t.status === "pending") || [];

  if (pendingTopups.length === 0) {
    return (
      <section>
        <PanelHeading
          title="Konfirmasi Topup"
          description="Lihat dan konfirmasi transfer manual QRIS yang menunggu verifikasi."
        />
        <EmptyState
          title="Tidak ada topup pending"
          description="Semua topup sudah dikonfirmasi atau tidak ada yang menunggu."
        />
      </section>
    );
  }

  return (
    <section>
      <PanelHeading
        title="Konfirmasi Topup"
        description="Lihat dan konfirmasi transfer manual QRIS yang menunggu verifikasi."
      />
      <div className="space-y-3">
        {pendingTopups.map((t) => (
          <Card key={t.id} className="gap-0 py-0 shadow-none">
            <CardContent className="p-5 sm:p-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <h3 className="text-lg font-semibold">{t.reference}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    User: {t.user_name ?? t.user_id.slice(0, 8)} • Jumlah: {formatCurrency(t.amount_rupiah)}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Kredit: {formatCurrency(t.credit_amount)} • Dibuat: {formatGenDate(t.created_at)}
                  </p>
                </div>
                <form action={confirmTopup} className="inline">
                  <input type="hidden" name="topupId" value={t.id} />
                  <SubmitButton
                    className="min-h-11 h-9 px-3 text-xs"
                    pendingLabel="Memproses..."
                    confirmMessage={`Konfirmasi topup ${t.reference}? Kredit ${formatCurrency(
                      t.credit_amount
                    )} akan ditambahkan ke wallet user.`}
                  >
                    Konfirmasi
                  </SubmitButton>
                </form>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Panel: Riwayat Topup (yang sudah dibayar)                           */
/* ------------------------------------------------------------------ */

export function TopupHistoryPanel({ history }: { history?: CosplayTopupHistory[] }) {
  const rows = history ?? [];
  const total = rows.reduce((sum, t) => sum + (t.amount_rupiah ?? 0), 0);

  return (
    <section>
      <PanelHeading
        title="Riwayat Topup"
        description="Topup yang kreditnya sudah masuk wallet. Sumbernya ledger, jadi topup lama tanpa baris pesanan tetap tercatat."
      />

      {rows.length === 0 ? (
        <EmptyState
          title="Belum ada topup lunas"
          description="Topup yang sudah dikonfirmasi akan tercatat di sini."
        />
      ) : (
        <div className="overflow-x-auto border rounded-lg">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="p-3">Pengguna</th>
                <th className="p-3">Referensi</th>
                <th className="p-3">Nominal</th>
                <th className="p-3">Kredit</th>
                <th className="p-3">Masuk</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.id} className="border-b">
                  <td className="p-3">{t.user_name ?? t.user_id.slice(0, 8)}</td>
                  <td className="p-3 font-mono text-xs">{t.reference}</td>
                  <td className="p-3">
                    {t.amount_rupiah === null ? (
                      <span className="text-muted-foreground">tidak tercatat</span>
                    ) : (
                      formatCurrency(t.amount_rupiah)
                    )}
                  </td>
                  <td className="p-3">{t.credit_amount.toLocaleString("id-ID")}</td>
                  <td className="p-3">{formatGenDate(t.paid_at)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-muted/30 font-medium">
                <td className="p-3" colSpan={2}>
                  Total
                </td>
                <td className="p-3">{formatCurrency(total)}</td>
                <td className="p-3" colSpan={2} />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Panel utama dengan 5 tab internal                                   */
/* ------------------------------------------------------------------ */

type TabId = "styles" | "generations" | "credits" | "topups" | "history";

const TAB_LABELS: Record<TabId, string> = {
  styles: "Katalog Gaya",
  generations: "Moderasi Generasi",
  credits: "Kredit Pengguna",
  topups: "Konfirmasi Topup",
  history: "Riwayat Topup",
};

type CosplayLabPanelProps = {
  styles?: CosplayStyle[];
  generations?: CosplayGeneration[];
  users?: UserCredit[];
  topups?: CosplayTopup[];
  history?: CosplayTopupHistory[];
};

export function CosplayLabPanel({
  styles = [],
  generations = [],
  users = [],
  topups = [],
  history = [],
}: CosplayLabPanelProps = {}) {
  const [activeTab, setActiveTab] = useState<TabId>("styles");

  /* Data di-load via REST service-role di sisi server melalui props;
     di sini kita anggap kosong saat build awal. Isian nyata ditempel
     oleh server component wrapper di app/admin/cosplaylab/page.tsx. */

  return (
    <section>
      <PanelHeading
        title="Cosplay Lab — Admin"
        description="Kelola katalog gaya, moderasi generasi, dan kredit pengguna untuk fitur micro-transaksi generate gambar cosplay."
      />

      <div role="tablist" aria-label="Tab Cosplay Lab admin" className="mb-6 flex flex-wrap gap-1 border-b">
        {(Object.keys(TAB_LABELS) as TabId[]).map((tab) => {
          const isActive = activeTab === tab;
          return (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              role="tab"
              aria-selected={isActive}
              className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? "border-blue-300 text-foreground bg-gradient-to-r from-secondary to-muted"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
            >
              {TAB_LABELS[tab]}
            </button>
          );
        })}
      </div>

      {activeTab === "styles" && <StyleCatalogPanel styles={styles} />}
      {activeTab === "generations" && <GenerationModerationPanel generations={generations} />}
      {activeTab === "credits" && <CreditPanel users={users} />}
      {activeTab === "topups" && <TopupConfirmationPanel topups={topups} />}
      {activeTab === "history" && <TopupHistoryPanel history={history} />}
    </section>
  );
}