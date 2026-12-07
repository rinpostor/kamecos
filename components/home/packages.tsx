import Image from "next/image";
import { Check } from "lucide-react";
import { connection } from "next/server";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { formatRupiah } from "@/lib/format";

const PACKAGE_IMAGES: Record<string, string> = {
  "Quick Session": "/images/paket-quick-session-neon.webp",
  "Private One": "/images/paket-private-one-neon.webp",
  "Private Duo": "/images/paket-private-duo-neon.webp",
};

export async function Packages() {
  await connection();

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("packages")
    .select("name, price, description, features")
    .eq("is_active", true)
    .order("sort_order");

  const shown: { name: string; price: number; desc: string; features: string[] }[] =
    !error && data && data.length > 0
      ? data
          .filter((p) => p.price != null)
          .map((p) => ({
            name: p.name,
            price: p.price,
            desc: p.description,
            features: p.features ?? [],
          }))
      : [];

  return (
    <div className="py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4">
        <div className="mb-12 text-center">
          <h2 className="text-3xl font-bold tracking-tight">Paket & Harga</h2>
          <p className="mt-2 text-muted-foreground">
            Harga sama untuk semua fotografer — kamu pilih paketnya, bukan tawarnya.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {shown.length === 0 ? (
            <p className="mt-4 text-center text-sm text-muted-foreground">
              Belum ada paket yang tersedia saat ini.
            </p>
          ) : (
            <>
              {shown.map((p) => (
                <Card key={p.name} className="plx-rise flex flex-col h-full border border-purple-400/30 rounded-2xl shadow-sm overflow-hidden transition-all hover:shadow-lg hover:shadow-purple-900/30">
                  <div className="relative h-56 overflow-hidden bg-muted">
                    <div className="plx-layer absolute inset-0 -top-6 -bottom-6" style={{ ["--depth" as string]: 0.4 }}>
                      <Image
                        fill
                        sizes="(max-width: 768px) 100vw, 33vw"
                        src={PACKAGE_IMAGES[p.name] ?? "/images/paket-quick-session-neon.webp"}
                        alt={`Ilustrasi ${p.name}`}
                        className="object-cover"
                        priority={shown.indexOf(p) === 0}
                      />
                    </div>
                    <Badge variant="secondary" className="absolute left-4 top-4 z-10">
                      {p.name}
                    </Badge>
                  </div>
                  <CardContent className="p-6 flex flex-col gap-4">
                    <div className="text-center">
                      <p className="text-3xl font-bold">{formatRupiah(p.price)}</p>
                      <p className="mt-1 text-sm text-muted-foreground">{p.desc}</p>
                    </div>
                    <ul className="space-y-2">
                      {p.features.map((f) => (
                        <li key={f} className="flex items-start gap-2">
                          <Check className="size-4 text-emerald-400 shrink-0 mt-0.5" />
                          <span className="text-sm">{f}</span>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              ))}
            </>
          )}
        </div>

        <p className="mt-10 text-center text-sm text-muted-foreground">
          Harga paket ditetapkan oleh platform dan sama untuk semua paket. Pembayaran dilakukan penuh (tanpa DP) di awal.
        </p>
        <p className="mt-2 text-center text-sm text-muted-foreground">
          Punya proyek grup / event? Tersedia paket{" "}
          <strong>Community Project</strong> — hubungi admin.
        </p>
      </div>
    </div>
  );
}
