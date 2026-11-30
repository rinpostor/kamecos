"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ShieldAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/client";

type Phase = "processing" | "error";

const SESSION_POLL_INTERVAL_MS = 250;
const SESSION_POLL_ATTEMPTS = 24;

function friendlyError(description: string | null | undefined, code: string | null | undefined) {
  const text = (description || "").replace(/\+/g, " ");
  if (code === "otp_expired" || /expired/i.test(text)) {
    return "Tautan sudah kedaluwarsa atau sudah dipakai. Silakan minta tautan baru.";
  }
  if (text) return `Tautan tidak valid: ${text}`;
  return "Tautan masuk tidak valid atau sudah kedaluwarsa.";
}

/**
 * Penampung hasil /auth/callback.
 *
 * Project Supabase ini memakai Implicit Flow: token session datang di fragment
 * hash (#access_token=...), bukan di query param (?code=). Fragment hash tidak
 * pernah dikirim ke server, jadi route handler (server-side) tidak bisa
 * membacanya. Karena itu halaman ini harus berjalan di browser.
 *
 * Catatan penting: @supabase/ssr selalu memaksa `flowType: "pkce"` dan
 * auth-js menolak fragment hash implicit flow saat flowType pkce
 * ("Not a valid PKCE flow url."). Jadi hash tidak bisa diproses otomatis;
 * sesi harus di-set manual dari token yang ada di hash.
 *
 * Query param ?code= tetap ditangani supaya alur PKCE tetap bekerja kalau
 * flow project diubah nanti.
 */
export function AuthCallbackForm({ next }: { next: string }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [phase, setPhase] = useState<Phase>("processing");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const hashError = hashParams.get("error");
      const hashErrorCode = hashParams.get("error_code");
      const hashDescription = hashParams.get("error_description");
      const accessToken = hashParams.get("access_token");
      const refreshToken = hashParams.get("refresh_token");
      const code = new URLSearchParams(window.location.search).get("code");

      // Bersihkan fragment dari URL secepatnya supaya token tidak ikut
      // tersimpan di riwayat browser atau ter-copy bersama tautan.
      if (window.location.hash) {
        window.history.replaceState(
          null,
          "",
          window.location.pathname + window.location.search
        );
      }

      if (hashError) {
        setPhase("error");
        setErrorMessage(friendlyError(hashDescription, hashErrorCode));
        return;
      }

      // Implicit Flow: set session manual dari token di fragment hash.
      if (accessToken && refreshToken) {
        const { error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        if (error) {
          setPhase("error");
          setErrorMessage(friendlyError(error.message, error.code));
          return;
        }
        if (cancelled) return;
        router.replace(next);
        router.refresh();
        return;
      }

      // PKCE: tukar kode dengan session.
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) {
          setPhase("error");
          setErrorMessage(friendlyError(error.message, error.code));
          return;
        }
        if (cancelled) return;
        router.replace(next);
        router.refresh();
        return;
      }

      // Fallback: session mungkin sudah tersimpan (mis. pengguna membuka
      // tautan yang sama dua kali).
      for (let attempt = 0; attempt < SESSION_POLL_ATTEMPTS; attempt += 1) {
        const { data } = await supabase.auth.getSession();

        if (data.session) {
          if (cancelled) return;
          router.replace(next);
          router.refresh();
          return;
        }

        await new Promise((resolve) => setTimeout(resolve, SESSION_POLL_INTERVAL_MS));
      }

      if (cancelled) return;
      setPhase("error");
      setErrorMessage(
        "Sesi tidak berhasil dibuat. Tautan mungkin sudah kedaluwarsa atau sudah dipakai."
      );
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [next, router, supabase]);

  if (phase === "error") {
    return (
      <Card>
        <CardContent className="grid gap-3 p-6 text-center">
          <ShieldAlert className="mx-auto size-6 text-destructive" aria-hidden="true" />
          <h1 className="text-lg font-semibold">Tautan tidak bisa dipakai</h1>
          <p className="text-sm text-muted-foreground">{errorMessage}</p>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <Button variant="outline" asChild>
              <a href="/login">Kembali ke halaman masuk</a>
            </Button>
            <Button asChild>
              <a href="/lupa-password">Minta tautan baru</a>
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="grid gap-3 p-6 text-center">
        <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" aria-hidden="true" />
        <p className="text-sm text-muted-foreground">Memproses tautan masuk...</p>
      </CardContent>
    </Card>
  );
}
