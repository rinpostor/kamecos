import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center px-4 py-20 text-center">
      <p className="text-sm font-medium text-muted-foreground">404</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Halaman tidak ditemukan</h1>
      <p className="mt-3 text-muted-foreground">
        Halaman yang kamu cari tidak tersedia atau sudah dipindahkan.
      </p>
      <Button asChild className="mt-8">
        <Link href="/">Kembali ke beranda</Link>
      </Button>
    </div>
  );
}
