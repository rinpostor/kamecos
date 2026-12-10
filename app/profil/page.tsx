import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";

import { getAuthProfile } from "@/lib/auth/guards";
import { ownedAvatarUrl } from "@/lib/storage/avatar";
import { dashboardPathForRole, roleLabel } from "@/lib/auth/roles";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

function initials(name: string | null, email: string) {
  const src = (name?.trim() || email || "?").trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

async function ProfilContent() {
  await connection();
  const profile = await getAuthProfile();
  if (!profile) redirect("/login?next=/profil");

  const displayName = profile.full_name?.trim() || profile.email;
  const avatarUrl = ownedAvatarUrl(profile.avatar_url, profile.id);

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:py-14">
      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <Avatar className="size-16 border">
              {avatarUrl ? (
                <AvatarImage src={avatarUrl} alt={displayName} />
              ) : null}
              <AvatarFallback className="text-lg">
                {initials(profile.full_name, profile.email)}
              </AvatarFallback>
            </Avatar>
            <div className="space-y-1">
              <CardTitle className="text-2xl">{displayName}</CardTitle>
              <CardDescription>{profile.email}</CardDescription>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Badge variant="secondary">{roleLabel(profile.role)}</Badge>
                {profile.handle ? (
                  <Badge variant="outline">@{profile.handle}</Badge>
                ) : null}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link href={dashboardPathForRole(profile.role)}>Buka Dashboard</Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border p-3">
              <p className="text-muted-foreground">Nama</p>
              <p className="font-medium">{profile.full_name || "-"}</p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-muted-foreground">Handle</p>
              <p className="font-medium">{profile.handle ? `@${profile.handle}` : "-"}</p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-muted-foreground">Peran</p>
              <p className="font-medium">{roleLabel(profile.role)}</p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-muted-foreground">Email</p>
              <p className="font-medium break-all">{profile.email}</p>
            </div>
          </div>
          <p className="text-muted-foreground">
            Halaman profil publik kamu dapat dilihat melalui tautan profil sesuai peran setelah
            data profil publik dilengkapi.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

export default function ProfilPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Memuat profil...</div>}>
      <ProfilContent />
    </Suspense>
  );
}
