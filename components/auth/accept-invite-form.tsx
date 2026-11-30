"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, ShieldAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/client";

type Phase = "verifying" | "ready" | "saving" | "done" | "error";

const MIN_PASSWORD_LENGTH = 6;

export function AcceptInviteForm({ tokenHash }: { tokenHash: string | null }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  // Token kosong berarti link tidak lengkap. Kasus itu ditangani lewat state
  // awal (derived), bukan setState sinkron di dalam effect.
  const [phase, setPhase] = useState<Phase>(tokenHash ? "verifying" : "error");
  const [errorMessage, setErrorMessage] = useState<string | null>(
    tokenHash ? null : "Link undangan tidak lengkap. Minta admin mengirim ulang linknya."
  );
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [destination, setDestination] = useState<string>("/dashboard/kameko");

  useEffect(() => {
    // Salin ke const lokal supaya tipe tetap string (bukan string | null)
    // di dalam closure async.
    const token = tokenHash;
    if (!token) return;

    let cancelled = false;

    // Function expression (bukan declaration) supaya narrowing `token` jadi
    // string tetap berlaku di dalam closure.
    const verify = async () => {
      const { data, error } = await supabase.auth.verifyOtp({
        token_hash: token,
        type: "invite",
      });

      if (cancelled) return;

      if (error) {
        setPhase("error");
        setErrorMessage(
          error.message.toLowerCase().includes("expired")
            ? "Link undangan sudah kedaluwarsa atau sudah dipakai. Minta admin mengirim link baru."
            : `Link undangan tidak dapat dipakai: ${error.message}`
        );
        return;
      }

      setEmail(data.user?.email ?? null);

      // Tentukan halaman tujuan dari role profil yang baru saja dinaikkan admin.
      const userId = data.user?.id;
      if (userId) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", userId)
          .maybeSingle();
        if (!cancelled && profile?.role) {
          setDestination(
            profile.role === "admin"
              ? "/admin"
              : profile.role === "kameko"
                ? "/dashboard/kameko"
                : "/dashboard/cosplayer"
          );
        }
      }

      if (!cancelled) setPhase("ready");
    };

    void verify();
    return () => {
      cancelled = true;
    };
  }, [supabase, tokenHash]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldError(null);

    if (password.length < MIN_PASSWORD_LENGTH) {
      setFieldError(`Kata sandi minimal ${MIN_PASSWORD_LENGTH} karakter.`);
      return;
    }
    if (password !== passwordConfirm) {
      setFieldError("Konfirmasi kata sandi tidak sama.");
      return;
    }

    setPhase("saving");
    const { error } = await supabase.auth.updateUser({ password });

    if (error) {
      setPhase("error");
      setErrorMessage(`Gagal menyimpan kata sandi: ${error.message}`);
      return;
    }

    setPhase("done");
    router.replace(destination);
    router.refresh();
  }

  if (phase === "verifying") {
    return (
      <Card>
        <CardContent className="grid gap-3 p-6 text-center">
          <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" aria-hidden="true" />
          <p className="text-sm text-muted-foreground">Memverifikasi undangan...</p>
        </CardContent>
      </Card>
    );
  }

  if (phase === "error") {
    return (
      <Card>
        <CardContent className="grid gap-3 p-6 text-center">
          <ShieldAlert className="mx-auto size-6 text-destructive" aria-hidden="true" />
          <h1 className="text-lg font-semibold">Undangan tidak dapat dipakai</h1>
          <p className="text-sm text-muted-foreground">{errorMessage}</p>
          <div className="mt-2">
            <Button variant="outline" asChild>
              <a href="/login">Kembali ke halaman masuk</a>
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (phase === "done") {
    return (
      <Card>
        <CardContent className="grid gap-3 p-6 text-center">
          <CheckCircle2 className="mx-auto size-6 text-primary" aria-hidden="true" />
          <h1 className="text-lg font-semibold">Akun siap dipakai</h1>
          <p className="text-sm text-muted-foreground">Mengalihkan ke dashboard...</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="grid gap-4 p-6">
        <div className="grid gap-1">
          <h1 className="text-lg font-semibold">Buat kata sandi</h1>
          <p className="text-sm text-muted-foreground">
            {email
              ? `Undangan diterima untuk ${email}. Buat kata sandi untuk mulai masuk.`
              : "Undangan diterima. Buat kata sandi untuk mulai masuk."}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="invite-password">Kata sandi</Label>
            <Input
              id="invite-password"
              type="password"
              required
              minLength={MIN_PASSWORD_LENGTH}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="new-password"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="invite-password-confirm">Ulangi kata sandi</Label>
            <Input
              id="invite-password-confirm"
              type="password"
              required
              minLength={MIN_PASSWORD_LENGTH}
              value={passwordConfirm}
              onChange={(event) => setPasswordConfirm(event.target.value)}
              autoComplete="new-password"
            />
          </div>

          {fieldError ? (
            <p role="alert" className="text-sm text-destructive">
              {fieldError}
            </p>
          ) : null}

          <Button type="submit" className="min-h-11 w-full" disabled={phase === "saving"}>
            {phase === "saving" ? "Menyimpan..." : "Simpan kata sandi & masuk"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
