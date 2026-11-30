"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function KamekoDashboardError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6">
      <Card>
        <CardHeader>
          <CardTitle>Dashboard kameko belum dapat dimuat</CardTitle>
          <CardDescription>
            Data booking, jadwal, atau profil tidak berhasil diambil. Periksa
            koneksi lalu coba lagi.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button type="button" onClick={reset} className="min-h-11">
            Muat ulang dashboard
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
