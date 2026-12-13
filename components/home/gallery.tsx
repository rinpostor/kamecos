import { connection } from "next/server";
import { fetchFeaturedGallery } from "@/lib/data";
import { GalleryGrid } from "@/components/home/gallery-grid";

export async function Gallery() {
  await connection();
  const items = await fetchFeaturedGallery();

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
          <GalleryGrid items={items} />
        )}
      </div>
    </div>
  );
}
