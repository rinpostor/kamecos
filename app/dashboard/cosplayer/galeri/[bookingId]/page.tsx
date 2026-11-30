import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { GalleryViewer } from "@/components/dashboard/cosplayer/gallery-viewer";
import { getGalleryByBooking } from "@/app/dashboard/cosplayer/actions";
import { requireAuth } from "@/lib/auth/guards";
import { dashboardPathForRole } from "@/lib/auth/roles";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Galeri Hasil Foto",
  description: "Unduh foto hasil sesi pemotretan Anda.",
};

type PageProps = {
  params: Promise<{ bookingId: string }>;
};

async function GalleryPageContent({ params }: PageProps) {
  await connection();
  const { bookingId } = await params;

  const viewer = await requireAuth();
  if (viewer.role !== "cosplayer") redirect(dashboardPathForRole(viewer.role));

  const result = await getGalleryByBooking(bookingId);

  if (!result.ok) {
    // (a) Booking belum selesai
    if (result.reason === "not_completed") {
      return (
        <div className="mx-auto w-full max-w-3xl px-4 py-10">
          <Card>
            <CardHeader className="text-center">
              <CardTitle>Galeri belum tersedia</CardTitle>
              <CardDescription>Galeri tersedia setelah sesi selesai.</CardDescription>
            </CardHeader>
            <CardContent className="flex justify-center">
              <Button asChild>
                <a href={dashboardPathForRole("cosplayer")}>Kembali ke Dashboard</a>
              </Button>
            </CardContent>
          </Card>
        </div>
      );
    }
    // (c) Gagal muat
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-10">
        <Card>
          <CardHeader className="text-center">
            <CardTitle>Galeri tidak dapat dimuat</CardTitle>
            <CardDescription>{result.message}</CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center">
            <Button asChild>
              <a href={dashboardPathForRole("cosplayer")}>Kembali ke Dashboard</a>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const items = result.ok ? (result.items ?? []) : [];

  if (items.length === 0) {
    // (b) Empty state: booking selesai tapi belum ada foto
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-10">
        <Card>
          <CardHeader className="text-center">
            <CardTitle>Belum ada foto hasil</CardTitle>
            <CardDescription>
              Sesi sudah selesai, tetapi kameko belum mengunggah foto hasil.
              Silakan hubungi kameko atau coba lagi nanti.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center">
            <Button asChild>
              <a href={dashboardPathForRole("cosplayer")}>Kembali ke Dashboard</a>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">Galeri Hasil</p>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Hasil Foto Sesi</h1>
        </div>
      </div>

      <GalleryViewer items={items} bookingId={bookingId} />
    </div>
  );
}

export default function GalleryPage({ params }: PageProps) {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Memuat galeri...</div>}>
      <GalleryPageContent params={params} />
    </Suspense>
  );
}