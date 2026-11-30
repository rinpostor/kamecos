import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { connection } from "next/server";
import { initials } from "@/lib/format";
import { getFeaturedCosplayers } from "@/lib/data";

const coverGradients = [
  "from-fuchsia-400 to-purple-500",
  "from-sky-400 to-indigo-500",
  "from-rose-400 to-red-500",
  "from-emerald-400 to-teal-500",
  "from-amber-400 to-orange-500",
  "from-violet-400 to-purple-600",
  "from-cyan-400 to-blue-500",
  "from-pink-400 to-fuchsia-500",
];

export async function FeaturedCosplayers() {
  await connection();
  const list = await getFeaturedCosplayers(4);

  return (
    <section id="cosplayer" className="py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-4">
        <div className="mb-12 text-center">
          <div className="flex items-center justify-center gap-2 mb-4">
            <div className="h-10 w-10 rounded-full bg-gradient-to-r from-white to-blue-100 text-primary flex items-center justify-center">
              <span className="text-lg">🎭</span>
            </div>
            <h2 className="text-3xl font-bold tracking-tight">Cosplayer Unggulan</h2>
          </div>
          <p className="text-muted-foreground">
            Cosplayer aktif dalam komunitas cosplay Indonesia, siap untuk sesi foto karakter favoritmu.
          </p>
        </div>

        {list.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-purple-200 p-12 text-center bg-purple-50">
            <p className="text-sm text-muted-foreground">
              Belum ada cosplayer yang tersedia saat ini.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
            {list.map((c, i) => (
              <Card
                key={c.id}
                className="overflow-hidden py-0 border border-purple-100 hover:border-primary/50 transition-all hover:shadow-lg hover:shadow-purple-100/50"
              >
                <div
                  className={`flex h-36 items-center justify-center bg-gradient-to-br text-4xl font-bold text-white sm:h-40 ${c.avatarUrl ? "" : coverGradients[i % coverGradients.length]} relative overflow-hidden`}
                >
                  {/* Decorative star accent */}
                  <div className="absolute top-4 right-4 h-6 w-6 bg-yellow-400 rounded-full flex items-center justify-center animate-bounce">
                    <span className="text-[10px] text-black font-bold">✨</span>
                  </div>
                  {c.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={c.avatarUrl}
                      alt={c.name}
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <span>{initials(c.name)}</span>
                  )}
                </div>
                <CardContent className="space-y-1.5 p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold leading-none text-foreground">{c.name}</p>
                    {c.promoted ? <Badge variant="secondary">Dipromosikan</Badge> : null}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {c.handle} · {c.city}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Badge variant="secondary" className="bg-purple-50 border-purple-200 text-purple-700">
                      {c.genre}
                    </Badge>
                    <Badge variant="outline" className="text-xs border-purple-200 text-purple-600">
                      Cosplayer
                    </Badge>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
