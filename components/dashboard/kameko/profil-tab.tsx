"use client";

import { useActionState, useState } from "react";
import { Loader2 } from "lucide-react";

import { updateKamekoProfile, updateBankDetails } from "@/app/dashboard/kameko/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type ProfilTabProps = {
  profile: {
    id: string;
    email: string;
    full_name: string;
    handle: string | null;
    city: string | null;
    bio: string | null;
    styles: string[];
    avatar_url: string | null;
    bank_name: string | null;
    bank_account_number: string | null;
    bank_account_name: string | null;
    is_verified: boolean;
  };
};

const STYLE_OPTIONS = [
  "Dark Fantasy",
  "Pop / Bright",
  "Special Effects",
  "Cyberpunk",
  "Tradisional",
  "Minimalis",
  "Dramatis",
  "Estetik Jepang",
  "Cosplay Studio",
  "Outdoor",
];

function styleOptionsFor(stored: string[] | null | undefined): string[] {
  const merged = [...STYLE_OPTIONS];
  for (const s of stored ?? []) {
    const value = String(s).trim();
    if (value && !merged.includes(value)) merged.push(value);
  }
  return merged;
}

function emptyState() {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground sm:p-16">
      <div className="mb-3 size-6 opacity-50" aria-hidden="true" />
      <h3 className="mb-1 font-medium text-foreground">Profil tidak tersedia</h3>
      <p>Data profil kameko tidak dapat dimuat.</p>
    </div>
  );
}

function BankAccountForm({ profile }: { profile: ProfilTabProps["profile"] }) {
  const [bankState, bankAction, bankPending] = useActionState(
    updateBankDetails,
    { status: "idle", message: null },
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Rekening Payout</CardTitle>
        <CardDescription>
          Isi nomor rekening untuk menerima pembayaran from booking. {profile.is_verified ? "" : "Akun Anda belum diverifikasi admin."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form action={bankAction}>
          <input type="hidden" name="userId" value={profile.id} />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="bankName">Nama Bank</Label>
              <Input
                id="bankName"
                name="bankName"
                defaultValue={profile.bank_name ?? ""}
                maxLength={50}
                placeholder="Contoh: BCA, BNI, Mandiri"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="bankAccountName">Nama Pemilik Rekening</Label>
              <Input
                id="bankAccountName"
                name="bankAccountName"
                defaultValue={profile.bank_account_name ?? ""}
                maxLength={100}
                placeholder="Nama rekening"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="bankAccountNumber">Nomor Rekening</Label>
              <Input
                id="bankAccountNumber"
                name="bankAccountNumber"
                defaultValue={profile.bank_account_number ?? ""}
                maxLength={50}
                placeholder="123456789012345"
              />
            </div>
          </div>
          <Button type="submit" disabled={bankPending} className="mt-4 min-h-11">
            {bankPending ? (
              <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
            ) : null}
            Simpan Rekening
          </Button>
        </form>
        {bankState.message && (
          <p
            className={
              bankState.status === "error"
                ? "text-sm text-destructive"
                : "text-sm text-muted-foreground"
            }
            role={bankState.status === "error" ? "alert" : "status"}
          >
            {bankState.message}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

export function ProfilTab({ profile }: ProfilTabProps) {
  const [formData, setFormData] = useState({
    fullName: profile.full_name,
    city: profile.city ?? "",
    bio: profile.bio ?? "",
    styles: [...(profile.styles ?? [])],
  });
  const [updateState, updateAction, updatePending] = useActionState(
    updateKamekoProfile,
    { status: "idle", message: null },
  );

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    form.set("styles", formData.styles.join(","));
    form.set("avatarUrl", profile.avatar_url ?? "");
    updateAction(form);
  }

  function toggleStyle(style: string) {
    setFormData((prev) => {
      const styles = [...prev.styles];
      const index = styles.indexOf(style);
      if (index >= 0) styles.splice(index, 1);
      else styles.push(style);
      return { ...prev, styles };
    });
  }

  return (
    <div className="space-y-5">
      {(!profile.full_name && !profile.email) ? emptyState() : null}

      {/* Rekening Bank untuk Payout */}
      <BankAccountForm profile={profile} />

      {/* Edit form */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Edit profil</CardTitle>
          <CardDescription>
            Ubah nama, kota, bio, dan gaya pemotretan (genre).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 p-0 pt-4">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="profileFullName">Nama lengkap</Label>
              <Input
                id="profileFullName"
                name="fullName"
                defaultValue={formData.fullName}
                required
                maxLength={80}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="profileCity">Kota</Label>
              <Input
                id="profileCity"
                name="city"
                defaultValue={formData.city}
                maxLength={100}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="profileBio">Bio</Label>
              <Textarea
                id="profileBio"
                name="bio"
                defaultValue={formData.bio}
                maxLength={1000}
                rows={3}
                placeholder="Ceritakan keahlian dan gaya pemotretan Anda."
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="profileStyles">Gaya pemotretan (genre)</Label>
              <div className="grid grid-cols-3 gap-2">
                {styleOptionsFor(profile.styles).map((style) => {
                  const active = formData.styles.includes(style);
                  return (
                    <button
                      key={style}
                      type="button"
                      onClick={() => toggleStyle(style)}
                      aria-pressed={active}
                      className={cn(
                        "flex items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm transition-colors",
                        active
                          ? "bg-gradient-to-r from-secondary to-accent text-foreground border border-blue-200 border-primary"
                          : "bg-transparent text-muted-foreground border-border hover:bg-muted hover:border-border"
                      )}
                    >
                      <span className="size-3.5">{active ? "✓" : ""}</span>
                      {style}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-muted-foreground">
                Pilih satu atau lebih genre yang Anda tawarkan.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="profileHandle">Handle</Label>
              <Input
                id="profileHandle"
                name="handle"
                defaultValue={profile.handle ? `@${profile.handle}` : "-"}
                disabled
                readOnly
              />
              <p className="text-xs text-muted-foreground">
                Handle adalah nama unik di URL dan tidak dapat diubah.
              </p>
            </div>
            <div className="space-y-2 pt-2">
              <Label htmlFor="profileEmail">Email</Label>
              <Input
                id="profileEmail"
                name="email"
                defaultValue={profile.email}
                disabled
                readOnly
              />
            </div>
            {updateState.message && (
              <p
                className={
                  updateState.status === "error"
                    ? "text-sm text-destructive"
                    : "text-sm text-muted-foreground"
                }
                role={updateState.status === "error" ? "alert" : "status"}
              >
                {updateState.message}
              </p>
            )}
            <div className="flex items-center gap-3 pt-2">
              <Button
                type="submit"
                disabled={updatePending}
                className="min-h-11"
              >
                {updatePending ? (
                  <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
                ) : null}
                Simpan perubahan
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="rounded-xl border bg-muted/30 p-4">
        <div className="grid gap-3 sm:grid-cols-2 text-sm">
          <div className="space-y-1">
            <span className="text-muted-foreground">Email</span>
            <p className="font-medium break-all">{profile.email}</p>
          </div>
          <div className="space-y-1">
            <span className="text-muted-foreground">Peran</span>
            <p className="font-medium">Fotografer (Kameko)</p>
          </div>
          <div className="space-y-1">
            <span className="text-muted-foreground">Handle</span>
            <p className="font-medium">
              {profile.handle ? `@${profile.handle}` : "-"}
            </p>
          </div>
          <div className="space-y-1">
            <span className="text-muted-foreground">ID akun</span>
            <p className="font-mono text-xs break-all">{profile.id}</p>
          </div>
        </div>
      </div>
    </div>
  );
}