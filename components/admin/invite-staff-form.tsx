"use client";

import { useActionState, useState } from "react";
import { Check, Copy, Link2, Mail, UserPlus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  STAFF_ROLES,
  initialInviteStaffState,
  staffRoleLabel,
  type StaffRole,
} from "@/lib/admin-invite";

import { inviteStaffAccount } from "@/app/admin/actions";
import { SubmitButton } from "@/app/admin/submit-button";

export function InviteStaffForm() {
  const [state, formAction, pending] = useActionState(
    inviteStaffAccount,
    initialInviteStaffState
  );
  const [copied, setCopied] = useState(false);
  const [role, setRole] = useState<StaffRole>("kameko");

  async function copyInviteUrl() {
    if (!state.inviteUrl) return;
    try {
      await navigator.clipboard.writeText(state.inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard ditolak browser: link tetap tampil di kotak teks agar bisa
      // disalin manual.
    }
  }

  return (
    <Card className="gap-0 py-0 shadow-none">
      <CardContent className="grid gap-4 p-5">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 rounded-md bg-gradient-to-r from-secondary to-muted p-2 text-primary" aria-hidden="true">
            <UserPlus className="size-4" />
          </span>
          <div className="min-w-0">
            <h3 className="font-semibold">Undang kameko</h3>
            <p className="text-sm text-muted-foreground">
              Pendaftaran publik hanya untuk cosplayer. Akun kameko dibuat lewat undangan: role
              sudah disesuaikan sebelum penerima membuka link, jadi ia langsung masuk ke dashboard
              kameko.
            </p>
          </div>
        </div>

        <form action={formAction} className="grid gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="invite-email">Email</Label>
              <Input
                id="invite-email"
                name="email"
                type="email"
                required
                maxLength={160}
                placeholder="fotografer@studio.id"
                autoComplete="off"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="invite-name">Nama lengkap</Label>
              <Input
                id="invite-name"
                name="full_name"
                required
                maxLength={120}
                placeholder="Studio Foto Nusantara"
                autoComplete="off"
              />
            </div>
          </div>

          <div className="grid gap-1.5 sm:max-w-xs">
            <Label htmlFor="invite-role">Peran</Label>
            <select
              id="invite-role"
              name="role"
              value={role}
              onChange={(event) => setRole(event.target.value as StaffRole)}
              className="h-11 min-w-0 rounded-md border bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {STAFF_ROLES.map((value) => (
                <option key={value} value={value}>
                  {staffRoleLabel(value)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <SubmitButton
              className="min-h-11 w-full sm:w-auto"
              pendingLabel="Membuat undangan..."
              disabled={pending}
            >
              Buat link undangan
            </SubmitButton>
          </div>
        </form>

        {state.status === "error" && state.message ? (
          <p
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {state.message}
          </p>
        ) : null}

        {state.status === "success" && state.inviteUrl ? (
          <div className="grid gap-3 rounded-md border border-primary/30 bg-gradient-to-r from-secondary to-muted p-4">
            <div className="flex items-start gap-2">
              <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
              <p className="text-sm text-foreground">{state.message}</p>
            </div>

            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Mail className="size-3.5" aria-hidden="true" />
              <span>
                Belum ada SMTP, jadi email tidak dikirim otomatis. Salin link di bawah dan kirim
                manual (WhatsApp, email, atau tautan lain).
              </span>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                readOnly
                value={state.inviteUrl}
                aria-label="Link undangan"
                className="min-w-0 flex-1 rounded-md border bg-background px-3 py-2 font-mono text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                onFocus={(event) => event.currentTarget.select()}
              />
              <Button
                type="button"
                variant="outline"
                className="min-h-11 shrink-0"
                onClick={copyInviteUrl}
              >
                {copied ? (
                  <>
                    <Check className="size-4" aria-hidden="true" />
                    Tersalin
                  </>
                ) : (
                  <>
                    <Copy className="size-4" aria-hidden="true" />
                    Salin link
                  </>
                )}
              </Button>
            </div>

            <p className="flex items-start gap-2 text-xs text-muted-foreground">
              <Link2 className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <span>
                Link hanya berlaku sekali. Setelah dipakai, penerima membuat password sendiri dan
                langsung masuk ke dashboard.
              </span>
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
