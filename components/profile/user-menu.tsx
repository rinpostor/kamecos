"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, User } from "lucide-react";

import { createClient } from "@/lib/supabase/client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";

type Props = {
  name: string | null;
  email: string;
  avatarUrl?: string | null;
};

function initials(name: string | null, email: string) {
  const src = (name?.trim() || email || "?").trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

export function UserMenu({ name, email, avatarUrl }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const supabase = createClient();

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  async function keluar() {
    setOpen(false);
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const label = name?.trim() || email;

  return (
    <div ref={ref} className="relative">
      <Button
        type="button"
        variant="ghost"
        className="h-9 gap-2 px-2"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Avatar className="size-7">
          {avatarUrl ? <AvatarImage src={avatarUrl} alt={label} /> : null}
          <AvatarFallback className="text-[10px]">{initials(name, email)}</AvatarFallback>
        </Avatar>
        <span className="hidden max-w-32 truncate text-sm sm:inline">{label}</span>
      </Button>

      {open ? (
        <div
          role="menu"
          className="bg-popover text-popover-foreground absolute right-0 z-50 mt-2 w-56 overflow-hidden rounded-md border shadow-md"
        >
          <div className="border-b px-3 py-2">
            <p className="truncate text-sm font-medium">{label}</p>
            <p className="truncate text-xs text-muted-foreground">{email}</p>
          </div>
          <div className="p-1">
            <Link
              href="/profil"
              role="menuitem"
              className="hover:bg-accent hover:text-accent-foreground flex items-center gap-2 rounded-sm px-2 py-1.5 text-sm"
              onClick={() => setOpen(false)}
            >
              <User className="size-4" />
              Profil
            </Link>
            <button
              type="button"
              role="menuitem"
              className="hover:bg-accent hover:text-accent-foreground flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm"
              onClick={keluar}
            >
              <LogOut className="size-4" />
              Keluar
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
