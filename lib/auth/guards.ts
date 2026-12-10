import "server-only";

import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { ownedAvatarUrl } from "@/lib/storage/avatar";
import { dashboardPathForRole, type UserRole } from "@/lib/auth/roles";

export type AuthedProfile = {
  id: string;
  email: string;
  role: UserRole;
  full_name: string | null;
  handle: string | null;
  avatar_url: string | null;
};

/** Ambil user + profil; null kalau belum login. */
export async function getAuthProfile(): Promise<AuthedProfile | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  let { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name, handle, avatar_url")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) {
    // Fallback profil mirip ensureProfile: jangan biarkan login mengarah ke
    // /login lalu tiba-tiba redirect karena profil belum ada.
    await supabase.from("profiles").upsert(
      {
        id: user.id,
        role: "cosplayer",
        full_name: user.email ?? "Pengguna",
        handle:
          (user.email ?? "user").split("@")[0].toLowerCase() + "-" + user.id.slice(0, 4),
      },
      { onConflict: "id", ignoreDuplicates: true }
    );

    const profileRef = await supabase
      .from("profiles")
      .select("role, full_name, handle, avatar_url")
      .eq("id", user.id)
      .maybeSingle();
    profile = profileRef.data ?? null;
  }

  return {
    id: user.id,
    email: user.email ?? "",
    role: (profile?.role as UserRole) ?? "cosplayer",
    full_name: (profile?.full_name as string | null) ?? null,
    handle: (profile?.handle as string | null) ?? null,
    avatar_url: ownedAvatarUrl(profile?.avatar_url as string | null, user.id),
  };
}

/** Guard: wajib login. Redirect ke /login kalau belum. */
export async function requireAuth(): Promise<AuthedProfile> {
  const p = await getAuthProfile();
  if (!p) redirect("/login");
  return p;
}

/** Guard: wajib role admin. Non-admin diarahkan ke dashboard perannya. */
export async function requireAdmin(): Promise<AuthedProfile> {
  const p = await requireAuth();
  if (p.role !== "admin") redirect(dashboardPathForRole(p.role));
  return p;
}
