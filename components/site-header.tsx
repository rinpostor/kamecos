import Link from "next/link";
import { Camera } from "lucide-react";
import { connection } from "next/server";

import { getAuthProfile } from "@/lib/auth/guards";
import { UserMenu } from "@/components/profile/user-menu";
import { MobileNav } from "@/components/mobile-nav";
import { Button } from "@/components/ui/button";

/*
  site-header jadi async Server Component:
  - await connection() agar render per-request (baca cookie/session saat runtime)
  - ambil profil via getAuthProfile() dan tampilkan UserMenu bila login
*/
export async function SiteHeader() {
  await connection();
  const auth = await getAuthProfile();

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border bg-background">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
          <span className="flex size-8 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-violet-400 text-primary-foreground border border-primary/40">
            <Camera className="size-4" aria-hidden="true" />
          </span>
          <span className="text-lg">Kamecos</span>
        </Link>

        {/* Navigasi utama (desktop) */}
        <nav aria-label="Utama" className="hidden items-center gap-6 text-sm font-medium md:flex">
          <Link href="/kameko" className="text-muted-foreground transition-colors hover:text-foreground">
            Jelajahi Fotografer
          </Link>
          <Link href="/cosplayer" className="text-muted-foreground transition-colors hover:text-foreground">
            Jelajahi Cosplayer
          </Link>
          <Link href="/cosplay-lab" className="text-muted-foreground transition-colors hover:text-foreground">
            Cosplay Lab
          </Link>
        </nav>

        {/* Aksi kanan: menu user kalau login, kalau tidak tombol Masuk/Daftar */}
        <div className="flex items-center gap-2">
          {auth ? (
            <UserMenu
              name={auth.full_name}
              email={auth.email}
              avatarUrl={auth.avatar_url}
            />
          ) : (
            <>
              <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex">
                <Link href="/login">Masuk</Link>
              </Button>
              <Button size="sm" asChild className="hidden sm:inline-flex">
                <Link href="/daftar">Daftar</Link>
              </Button>
            </>
          )}
          <MobileNav
            isAuthed={Boolean(auth)}
            role={auth?.role ?? null}
            displayName={auth?.full_name ?? auth?.email ?? null}
          />
        </div>
      </div>
    </header>
  );
}
