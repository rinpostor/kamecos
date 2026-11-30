import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";

import { createClient } from "@/lib/supabase/server";
import { getBookingPackagesForKameko, getBookingSlotsForKameko } from "@/lib/booking";
import { BookingForm } from "@/components/booking/booking-form";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export const metadata: Metadata = {
  title: "Booking Kameko | Kamecos",
  description: "Pilih paket, jadwal, dan metode pembayaran untuk booking sesi foto cosplay.",
};

async function BookingContent({ params, searchParams }: PageProps) {
  await connection();
  const { id } = await params;
  const sp = (await searchParams) ?? {};
  const src = Array.isArray(sp.src) ? sp.src[0] : sp.src;

  const { options, dbReady, kamekoUuid, kamekoDbId, canonicalRef, kamekoName } = await getBookingPackagesForKameko(id);
  if (!kamekoName) notFound();
  const slots = await getBookingSlotsForKameko(kamekoUuid ?? kamekoDbId);

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  // Booking dibuat atas nama pemesan (cosplayer_id = user.id). Akun kameko/admin
  // tidak boleh memakai alur ini — server action sudah menolak, tapi UI juga
  // harus jujur agar tidak menjanjikan tombol yang pasti gagal.
  let viewerRole: string | null = null;
  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    viewerRole = (profile?.role as string | null) ?? null;
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:py-14">
      <Link
        href={`/profil/kameko/${canonicalRef}`}
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-4" /> Kembali ke profil
      </Link>

      <div className="mt-4 space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Booking {kamekoName}</h1>
        <p className="max-w-2xl text-muted-foreground">
          Pilih paket dan jadwal, lalu lakukan pembayaran penuh di awal. Dana akan ditahan
          (escrow) hingga sesi selesai. Ketersediaan final dikonfirmasi fotografer.
        </p>
        {!dbReady ? (
          <p className="rounded-md border border-amber-300/60 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Mode demo: data paket/booking untuk fotografer ini belum tersinkron ke database, jadi
            pemesanan belum dapat diproses. Profil dan paket tetap bisa dilihat.
          </p>
        ) : null}
      </div>

      <div className="mt-8">
        <BookingForm
          kamekoId={canonicalRef}
          kamekoDbId={kamekoUuid ?? kamekoDbId}
          kamekoName={kamekoName}
          options={options}
          slots={slots}
          dbReady={dbReady}
          loggedIn={!!user}
          viewerRole={viewerRole}
          source={src === "promoted" ? "promoted" : undefined}
        />
      </div>
    </div>
  );
}

/*
  Konsep: BookingContent membaca paket + sesi login per-request, jadi wajib
  ada di balik <Suspense> agar tidak memblokir prerender static shell.
*/
export default function BookingKamekoPage({ params, searchParams }: PageProps) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-4 py-10 text-sm text-muted-foreground sm:py-14">
          Memuat form booking...
        </div>
      }
    >
      <BookingContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}