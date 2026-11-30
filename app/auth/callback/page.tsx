import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthCallbackForm } from "@/components/auth/auth-callback-form";
import { getSafeRedirectPath } from "@/lib/auth/safe-redirect";

export const metadata: Metadata = {
  title: "Memproses tautan masuk",
  robots: { index: false, follow: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function singleValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

/*
  Konsep: halaman ini murni memproses session dari fragment hash, jadi
  seluruh pekerjaan terjadi di browser. Query param hanya dipakai untuk
  menentukan tujuan redirect, dan harus dibaca di dalam <Suspense> agar route
  tetap bisa di-prerender (cacheComponents aktif di repo ini).
*/
export default function AuthCallbackPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-12">
      <Suspense
        fallback={
          <div className="rounded-lg border p-6 text-center text-sm text-muted-foreground">
            Memproses tautan masuk...
          </div>
        }
      >
        <AuthCallbackContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function AuthCallbackContent({ searchParams }: { searchParams: SearchParams }) {
  const query = await searchParams;
  const next = getSafeRedirectPath(singleValue(query.next), "/dashboard");

  return <AuthCallbackForm next={next} />;
}
