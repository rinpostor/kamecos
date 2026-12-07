"use client";

import { useState } from "react";
import Link from "next/link";
import { LogIn, LogOut, Menu, User, UserPlus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { dashboardPathForRole } from "@/lib/auth/roles";

type MobileNavProps = {
  isAuthed?: boolean;
  role?: string | null;
  displayName?: string | null;
};

const links = [
  { href: "/", label: "Beranda" },
  { href: "/kameko", label: "Fotografer" },
  { href: "/cosplayer", label: "Cosplayer" },
  { href: "/cosplay-lab", label: "Cosplay Lab" },
];

export function MobileNav({ isAuthed = false, role, displayName }: MobileNavProps) {
  const [open, setOpen] = useState(false);
  const dashboardHref = dashboardPathForRole(role);

  return (
    <div className="md:hidden relative z-[100]">
      <button
        type="button"
        className="relative z-[101] flex size-11 items-center justify-center rounded-md text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        aria-label={open ? "Tutup menu" : "Buka menu"}
        aria-expanded={open}
        aria-controls="mobile-nav-panel"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        style={{ touchAction: "manipulation", pointerEvents: "auto" }}
      >
        <span className="sr-only">{open ? "Tutup menu" : "Buka menu"}</span>
        {open ? <X className="size-5" /> : <Menu className="size-5" />}
      </button>

      {open ? (
        <>
          <button
            type="button"
            aria-label="Tutup menu overlay"
            className="fixed inset-0 top-[4rem] z-[99] bg-black/40"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setOpen(false);
            }}
            style={{ touchAction: "manipulation", pointerEvents: "auto" }}
          />
          <nav
            id="mobile-nav-panel"
            aria-label="Navigasi mobile"
            className="fixed inset-x-0 top-[4rem] z-[100] border-b bg-card shadow-sm"
          >
            <div className="mx-auto flex max-w-6xl flex-col px-4 py-3">
              <ul className="flex flex-col">
                {links.map((l) => (
                  <li key={l.href}>
                    <Link
                      href={l.href}
                      className="block rounded-md px-3 py-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      onClick={() => setOpen(false)}
                    >
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>

              <div className="mt-2 border-t pt-3">
                {isAuthed ? (
                  <div className="flex flex-col gap-1">
                    {displayName ? (
                      <p className="px-3 pb-1 text-xs text-muted-foreground">
                        Masuk sebagai <span className="font-medium text-foreground">{displayName}</span>
                      </p>
                    ) : null}
                    <Link
                      href={dashboardHref}
                      className="flex items-center gap-2 rounded-md px-3 py-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      onClick={() => setOpen(false)}
                    >
                      <User className="size-4" /> Dashboard
                    </Link>
                    <form action="/auth/signout" method="post">
                      <button
                        type="submit"
                        className="flex w-full items-center gap-2 rounded-md px-3 py-3 text-left text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        onClick={() => setOpen(false)}
                      >
                        <LogOut className="size-4" /> Keluar
                      </button>
                    </form>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Button variant="outline" asChild className="w-full justify-start">
                      <Link href="/login" onClick={() => setOpen(false)}>
                        <LogIn className="mr-2 size-4" /> Masuk
                      </Link>
                    </Button>
                    <Button asChild className="w-full justify-start">
                      <Link href="/daftar" onClick={() => setOpen(false)}>
                        <UserPlus className="mr-2 size-4" /> Daftar
                      </Link>
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </nav>
        </>
      ) : null}
    </div>
  );
}
