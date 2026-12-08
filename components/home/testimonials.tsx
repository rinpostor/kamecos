import { Quote, Star } from "lucide-react";

const testimonials = [
  {
    name: "Sari Dewi",
    role: "Cosplayer",
    character: "Hatsune Miku",
    content:
      "Saya kesulitan mencari fotografer yang paham kostum anime sebelum menemukan Kamecos. Sekarang saya bisa booking kameko yang sesuai karakter saya dengan harga yang terjangkau.",
    rating: 5,
  },
  {
    name: "Rizal Pratama",
    role: "Kameko",
    character: "-",
    content:
      "Sebagai kameko, Kamecos membantu saya mendapatkan lebih banyak klien cosplayer. Sistem bookingnya sangat terstruktur dan pembayaran aman.",
    rating: 5,
  },
  {
    name: "Aulia Rahman",
    role: "Cosplayer",
    character: "Genshin Impact",
    content:
      "Harga paket sama untuk semua, jadi tidak perlu tawar-menawar. Lokasi dan konsep sesi kita diskusikan via chat setelah pembayaran, sangat nyaman.",
    rating: 4,
  },
];

export function Testimonials() {
  return (
    <div className="py-20 sm:py-24 border-y border-pink-300/20">
      <div className="mx-auto max-w-6xl px-4">
        <div className="mb-12 text-center">
          <div className="flex items-center justify-center gap-2 mb-4">
            <div className="gradient-ink h-10 w-10 rounded-full bg-gradient-to-r from-pink-400 to-violet-400 text-white flex items-center justify-center">
              <Quote className="h-5 w-5" />
            </div>
            <h2 className="text-3xl font-bold tracking-tight">Apa Kata Mereka?</h2>
          </div>
          <p className="text-muted-foreground">
            Cerita dari cosplayer dan kameko yang sudah bergabung di Kamecos.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
          {testimonials.map((t) => (
            <div key={t.name} className="plx-rise p-8 rounded-2xl border border-pink-300/30 bg-gradient-to-b from-[#2a1546]/60 to-violet-950/20 relative overflow-hidden">
              {/* Decorative quote mark */}
              <div className="absolute top-0 right-0 h-20 w-20 bg-pink-500/20 rounded-bl-2xl opacity-60" />
              
              <div className="flex items-center gap-3 mb-6">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-pink-400 to-violet-400 text-primary-foreground font-bold">
                  {t.name.charAt(0)}
                </div>
                <div>
                  <p className="font-bold text-base">{t.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {t.role} · {t.character}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 mb-6">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star
                    key={star}
                    className={`h-5 w-5 ${star <= t.rating ? "text-amber-400 fill-amber-400" : "text-pink-300/40"}`}
                    aria-hidden="true"
                  />
                ))}
              </div>

              <Quote className="absolute left-8 top-8 h-6 w-6 text-pink-300/30" aria-hidden="true" />

              <p className="text-sm text-muted-foreground leading-relaxed">
                &ldquo;{t.content}&rdquo;
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
