"use client";

import { useEffect } from "react";

import { Button } from "@/components/ui/button";

export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error("Dashboard admin gagal dimuat:", error);
  }, [error]);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-16 text-center">
      <h1 className="text-2xl font-semibold">Dashboard admin gagal dimuat</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
        Data Supabase atau akun Auth belum dapat diakses. Periksa konfigurasi service role, lalu coba muat ulang.
      </p>
      <Button type="button" className="mt-6 min-h-11" onClick={() => retry()}>
        Coba muat ulang
      </Button>
    </div>
  );
}
