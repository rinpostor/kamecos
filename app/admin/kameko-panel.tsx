import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

import { payKameko, updateKamekoVerification } from "./actions";
import type { AdminKameko } from "./data";
import { formatCurrency } from "./format";
import { EmptyState, Field, PanelHeading } from "./shared";
import { SubmitButton } from "./submit-button";

function payoutBlocker(kameko: AdminKameko, hasBankInfo: boolean) {
  if (!kameko.is_verified) return "Verifikasi kameko terlebih dahulu sebelum mencatat pembayaran.";
  if (!hasBankInfo) return "Kameko belum melengkapi nama bank, nomor rekening, dan nama pemilik rekening.";
  if (kameko.available_balance <= 0) return "Belum ada saldo dari sesi selesai yang bisa dibayarkan.";
  return null;
}

export function KamekoPanel({ kamekos }: { kamekos: AdminKameko[] }) {
  return (
    <section>
      <PanelHeading
        title="Verifikasi & pembayaran kameko"
        description="Verifikasi menandai profil yang sudah diperiksa admin. Setelah sesi selesai, transfer saldo ke rekening kameko lalu catat pembayarannya di sini. Pengaturan promosi diatur di menu Promosi."
      />

      {kamekos.length === 0 ? (
        <EmptyState
          title="Belum ada kameko"
          description="Profil dengan peran kameko akan muncul di sini setelah pengguna mendaftar."
        />
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {kamekos.map((kameko) => {
            const hasBankInfo =
              Boolean(kameko.bank_name) &&
              Boolean(kameko.bank_account_number) &&
              Boolean(kameko.bank_account_name);
            const blocker = payoutBlocker(kameko, hasBankInfo);
            const amountId = `payout-amount-${kameko.id}`;

            return (
              <Card key={kameko.id} className="gap-5 py-5 shadow-none">
                <CardContent className="space-y-5 px-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <h3 className="break-words text-lg font-semibold">{kameko.full_name}</h3>
                      <p className="mt-1 break-all text-sm text-muted-foreground">
                        @{kameko.handle} · {kameko.city ?? "Kota belum diisi"}
                      </p>
                      <p className="mt-2 text-sm text-muted-foreground">
                        Rating {Number(kameko.rating_avg).toFixed(1)} dari {kameko.rating_count} ulasan ·{" "}
                        {kameko.completed_sessions} sesi selesai
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Badge variant={kameko.is_verified ? "default" : "secondary"}>
                        {kameko.is_verified ? "Terverifikasi" : "Belum diverifikasi"}
                      </Badge>
                    </div>
                  </div>

                  <div className="border-t pt-4">
                    <h4 className="text-sm font-medium">Status verifikasi</h4>
                    <form action={updateKamekoVerification} className="mt-3">
                      <input type="hidden" name="id" value={kameko.id} />
                      <input type="hidden" name="is_verified" value={String(!kameko.is_verified)} />
                      <SubmitButton
                        variant={kameko.is_verified ? "outline" : "default"}
                        className="min-h-11 w-full sm:w-auto"
                        confirmMessage={
                          kameko.is_verified
                            ? `Cabut verifikasi ${kameko.full_name}?`
                            : `Verifikasi ${kameko.full_name} berdasarkan pemeriksaan yang sudah dilakukan?`
                        }
                        pendingLabel="Memperbarui..."
                      >
                        {kameko.is_verified ? "Cabut verifikasi" : "Verifikasi kameko"}
                      </SubmitButton>
                    </form>
                  </div>

                  <div className="border-t pt-4">
                    <h4 className="text-sm font-medium">Pembayaran kameko</h4>
                    <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                      <div>
                        <dt className="text-muted-foreground">Saldo belum dibayarkan</dt>
                        <dd className="mt-0.5 text-base font-semibold tabular-nums">
                          {formatCurrency(kameko.available_balance)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Bank</dt>
                        <dd className="mt-0.5 break-words font-medium">{kameko.bank_name ?? "Belum diisi"}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Nomor rekening</dt>
                        <dd className="mt-0.5 break-all font-medium tabular-nums">
                          {kameko.bank_account_number ?? "Belum diisi"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Nama pemilik rekening</dt>
                        <dd className="mt-0.5 break-words font-medium">
                          {kameko.bank_account_name ?? "Belum diisi"}
                        </dd>
                      </div>
                    </dl>

                    {blocker ? (
                      <p className="mt-4 text-sm text-muted-foreground">{blocker}</p>
                    ) : (
                      <form action={payKameko} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
                        <input type="hidden" name="kamekoId" value={kameko.id} />
                        <Field
                          id={amountId}
                          label="Nominal yang ditransfer (Rp)"
                          hint={`Maksimal ${formatCurrency(kameko.available_balance)}.`}
                          className="flex-1"
                        >
                          <Input
                            id={amountId}
                            name="amount"
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={kameko.available_balance}
                            step={1}
                            defaultValue={kameko.available_balance}
                            required
                            className="h-11"
                          />
                        </Field>
                        <SubmitButton
                          className="min-h-11 w-full sm:mb-6 sm:w-auto"
                          pendingLabel="Mencatat..."
                          confirmMessage={`Catat pembayaran ke ${kameko.full_name} (${kameko.bank_name} ${kameko.bank_account_number} a.n. ${kameko.bank_account_name})? Lakukan hanya setelah transfer benar-benar terkirim, karena saldo kameko langsung dikurangi.`}
                        >
                          Catat pembayaran
                        </SubmitButton>
                      </form>
                    )}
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
