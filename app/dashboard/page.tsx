import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";

import { requireAuth } from "@/lib/auth/guards";
import { dashboardPathForRole } from "@/lib/auth/roles";

async function DashboardRedirect() {
  await connection();
  // P0: wajib login + profil ada; tanpa profil tidak ada default role diam-diam.
  const profile = await requireAuth();
  redirect(dashboardPathForRole(profile.role));
  return null;
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Memuat...</div>}>
      <DashboardRedirect />
    </Suspense>
  );
}
