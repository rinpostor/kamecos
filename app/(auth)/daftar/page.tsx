"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useMemo, useState } from "react";

import { createClient } from "@/lib/supabase/client";
import { getSafeRedirectPath } from "@/lib/auth/safe-redirect";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function DaftarForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = getSafeRedirectPath(searchParams.get("next"), "/dashboard");
  const supabase = useMemo(() => createClient(), []);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const initialError =
    searchParams.get("error") === "auth_callback_failed"
      ? "Tautan konfirmasi tidak valid atau sudah kedaluwarsa. Silakan coba daftar ulang."
      : null;
  const [error, setError] = useState<string | null>(initialError);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError("Kata sandi minimal 6 karakter.");
      return;
    }

    setLoading(true);
    try {
      const emailRedirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { full_name: fullName },
          emailRedirectTo,
        },
      });

      if (signUpError) {
        setError(signUpError.message);
        return;
      }

      // Supabase mengembalikan user dengan identities kosong bila email sudah terdaftar.
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setError("Email ini sudah terdaftar. Silakan masuk.");
        return;
      }

      if (data.session) {
        router.push("/dashboard");
        router.refresh();
        return;
      }

      // Email confirmation aktif: tampilkan pesan cek email.
      setSent(true);
    } finally {
      setLoading(false);
    }
  }

  const [phone, setPhone] = useState("");

  return (
    <Card>
      <CardHeader className="space-y-1">
        <CardTitle className="text-xl">Buat akun</CardTitle>
        <CardDescription>
          Daftar sebagai cosplayer untuk mulai memesan fotografer.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {sent ? (
          <div className="space-y-4 text-sm">
            <p>
              Tautan konfirmasi telah dikirim ke <strong>{email}</strong>. Buka email kamu lalu
              klik tautan untuk mengaktifkan akun.
            </p>
            <p className="text-muted-foreground">
              Sudah konfirmasi?{" "}
              <Link href="/login" className="font-medium text-foreground underline-offset-4 hover:underline">
                Masuk
              </Link>
            </p>
          </div>
        ) : (
          <>
            <form onSubmit={onSubmit} className="space-y-4">
              {error ? (
                <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {error}
                </div>
              ) : null}
              <div className="space-y-2">
                <Label htmlFor="fullName">Nama lengkap</Label>
                <Input
                  id="fullName"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  autoComplete="name"
                  required
                  placeholder="Nama kamu"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  required
                  placeholder="kamu@email.com"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">Nomor WhatsApp (opsional)</Label>
                <Input
                  id="phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  autoComplete="tel"
                  placeholder="+62 8xxx xxx xxxx"
                />
                <p className="text-xs text-muted-foreground">
                  Nomor WA untuk notifikasi resmi dari Kamecos
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Kata sandi</Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                  required
                  minLength={6}
                  placeholder="Minimal 6 karakter"
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Pendaftaran publik saat ini hanya untuk akun cosplayer. Akun fotografer (kameko)
                dan admin dibuat melalui undangan/provisioning.
              </p>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Mendaftar..." : "Daftar"}
              </Button>
            </form>
            <p className="mt-4 text-center text-sm text-muted-foreground">
              Sudah punya akun?{" "}
              <Link href="/login" className="font-medium text-foreground underline-offset-4 hover:underline">
                Masuk
              </Link>
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export default function DaftarPage() {
  return (
    <Suspense fallback={<div className="text-center text-sm text-muted-foreground">Memuat...</div>}>
      <DaftarForm />
    </Suspense>
  );
}
