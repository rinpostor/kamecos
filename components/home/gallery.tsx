import { Badge } from "@/components/ui/badge";
import { connection } from "next/server";
import { fetchFeaturedGallery } from "@/lib/data";
import type { GalleryItem } from "@/lib/seed";

const borderGradients = [
  "border-t-4 border-purple-400",
  "border-t-4 border-pink-400",
  "border-t-4 border-violet-400",
  "border-t-4 border-emerald-400",
  "border-t-4 border-amber-400",
  "border-t-4 border-pink-400",
];

export async function Gallery() {
  await connection();
  const items = await fetchFeaturedGallery(8);

  return (
    <div className="py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-4">
        <div className="mb-12 text-center">
          <div className="flex items-center justify-center gap-2 mb-4">
            <div className="gradient-ink h-10 w-10 rounded-full bg-gradient-to-r from-pink-400 to-violet-400 text-white flex items-center justify-center">
              <span className="text-lg">📸</span>
            </div>
            <h2 className="text-3xl font-bold tracking-tight">Galeri Hasil Foto Cosplay</h2>
          </div>
          <p className="text-muted-foreground">
            Cuplikan hasil sesi foto cosplay dari anggota Kamecos — karakter,
            kostum, dan momen unggulan dari event komunitas.
          </p>
        </div>

        {items.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-pink-300/40 p-12 text-center bg-pink-500/10">
            <p className="text-sm text-muted-foreground">
              Belum ada item galeri yang tersedia saat ini.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {items.map((g: GalleryItem, i) => (
              <figure
                key={g.id}
                className={`plx-rise relative aspect-[3/4] overflow-hidden rounded-2xl border border-pink-300/30 ${borderGradients[i % borderGradients.length]} transition-all hover:border-primary/50 hover:shadow-lg hover:shadow-black/40`}
              >
                {g.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- URL dinamis (signed/blob), next/image tidak dipakai
                  <img
                    src={g.imageUrl}
                    alt={g.title}
                    className="aspect-[3/4] w-full h-full object-cover transition-transform hover:scale-105"
                    loading="lazy"
                  />
                ) : null}
                <div className="absolute inset-0 bg-black/40 opacity-0 transition-opacity hover:opacity-100 flex items-center justify-center">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-pink-500/20 border border-pink-300/40 text-pink-200 shadow-lg">
                    <span className="text-sm">🔍</span>
                  </div>
                </div>
                <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-4 text-left text-white">
                  <p className="font-bold leading-tight">{g.title}</p>
                  <p className="text-sm opacity-90">{g.cosplayerName}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Badge
                      variant="secondary"
                      className="bg-white/10 border-white/20 text-white hover:bg-white/20"
                    >
                      {g.genre}
                    </Badge>
                    <Badge variant="outline" className="text-[10px] border-white/30 text-white">
                      Cosplay Photo
                    </Badge>
                  </div>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
