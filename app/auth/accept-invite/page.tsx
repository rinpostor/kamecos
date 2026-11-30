import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { AcceptInviteForm } from "@/components/auth/accept-invite-form";

export const metadata: Metadata = {
  title: "Terima Undangan",
  description: "Buat kata sandi untuk akun kameko Kamecos.",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function singleValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

/*
  Konsep: token undangan dibaca dari query param, jadi kontennya dinamis per
  request. `searchParams` harus diakses di dalam <Suspense> agar route tetap
  bisa di-prerender sebagai static shell (cacheComponents aktif di repo ini).
*/
export default function AcceptInvitePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-12">
      <Suspense
        fallback={
          <div className="rounded-lg border p-6 text-center text-sm text-muted-foreground">
            Memuat undangan...
          </div>
        }
      >
        <AcceptInviteContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function AcceptInviteContent({ searchParams }: { searchParams: SearchParams }) {
  await connection();

  const query = await searchParams;
  const tokenHash = singleValue(query.token_hash);

  return <AcceptInviteForm tokenHash={tokenHash ?? null} />;
}
