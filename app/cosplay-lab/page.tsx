import { Suspense } from "react";
import { Metadata } from "next";
import { connection } from "next/server";

import { getActiveCosplayStyles, getUserCreditBalance } from "./actions";
import CosplayLabClient from "./GenerateForm";

export const metadata: Metadata = {
  title: "Cosplay Lab | Kamecos",
  description: "Transform foto Anda jadi cosplay dengan AI. Mudah, cepat, dan hasil menakjubkan!",
};

export const dynamic = "force-dynamic";

async function CosplayLabContent() {
  await connection();
  const [styles, credits] = await Promise.all([
    getActiveCosplayStyles(),
    getUserCreditBalance()
      .then((r) => r.balance)
      .catch(() => 0),
  ]);
  return <CosplayLabClient styles={styles} initialCredits={credits} />;
}

export default function CosplayLabPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <Suspense fallback={
        <div className="space-y-8 animate-pulse">
          <div className="h-8 w-3/4 bg-muted rounded" />
          <div className="h-4 w-1/2 bg-muted rounded" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1,2,3,4,5,6].map(i => (
              <div key={i} className="aspect-video bg-muted rounded-xl" />
            ))}
          </div>
        </div>
      }>
        <CosplayLabContent />
      </Suspense>
    </div>
  );
}