import "server-only";

import { createClient } from "@/lib/supabase/server";
import { type UserRole } from "@/lib/auth/roles";

/**
 * Hasil autentikasi + profil untuk server component/route.
 * `profile` null berarti pengguna login tetapi belum ada baris `profiles`
 * (sebaiknya dipanggil `ensureProfile()` untuk fallback).
 */
export type SessionUser = {
  id: string;
  email: string | undefined;
  isLoggedIn: boolean;
  role: UserRole;
  profile: { role: UserRole; full_name: string | null } | null;
};

export async function getSessionUser(): Promise<SessionUser> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { id: "", email: undefined, isLoggedIn: false, role: "cosplayer", profile: null };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name")
    .eq("id", user.id)
    .maybeSingle();

  const role = (profile?.role as UserRole | undefined) ?? "cosplayer";

  return {
    id: user.id,
    email: user.email ?? undefined,
    isLoggedIn: true,
    role,
    profile: profile
      ? { role: (profile.role as UserRole) ?? "cosplayer", full_name: profile.full_name }
      : null,
  };
}

/**
 * P0: Pastikan profil selalu ada. Melakukan upsert idempotent (hanya untuk
 * profile milik sendiri, immutabel) jika baris profil hilang.
 *
 * NOTE: Jika `profiles` belum punya policy insert (migrasi 0003 belum
 * diterapkan), upsert akan ditolak oleh RLS — fungsi ini tetap mengembalikan
 * role restriktif default agar aplikasi TIDAK pernah diam-diam menggunakan
 * role admin/kameko.
 */
export async function ensureProfile(): Promise<{
  role: UserRole;
  userId: string | null;
}> {
  const session = await getSessionUser();
  if (!session.isLoggedIn) {
    return { role: "cosplayer", userId: null };
  }

  if (session.profile) {
    return { role: session.role, userId: session.id };
  }

  // Profil hilang -> coba buat fallback (idempotent, hanya milik sendiri).
  const supabase = await createClient();
  const fallbackHandle =
    (session.email ?? "user").split("@")[0].toLowerCase() + "-" + session.id.slice(0, 4);

  await supabase.from("profiles").upsert(
    {
      id: session.id,
      role: "cosplayer",
      full_name: session.email ?? "Pengguna",
      handle: fallbackHandle,
    },
    { onConflict: "id", ignoreDuplicates: true }
  );

  // Setelah upsert, selalu gunakan role default (cosplayer) untuk mencegah
  // eskalasi role diam-diam saat profil hilang.
  return { role: "cosplayer", userId: session.id };
}
