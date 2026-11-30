import { ShieldCheck, Users, Camera, Rocket } from "lucide-react";

const features = [
  {
    icon: ShieldCheck,
    title: "Untuk Cosplayer",
    desc: "Temukan kameko sesuai karakter yang kamu cosplay, lihat portofolio dan ulasan, lalu booking paket dengan harga yang transparan.",
    color: "purple",
  },
  {
    icon: Camera,
    title: "Untuk Kameko",
    desc: "Dapatkan permintaan booking sesi foto cosplay dari cosplayer, kelola jadwal ketersediaan, dan terima pembayaran penuh yang aman.",
    color: "blue",
  },
  {
    icon: Users,
    title: "Komunitas Cosplay",
    desc: "Kamecos dirancang khusus untuk hobi cosplay Indonesia — dari anime, game, hingga komik. Semua berpusat di satu platform.",
    color: "pink",
  },
  {
    icon: Rocket,
    title: "Tanpa Studio Pribadi",
    desc: "Kamecos adalah agregator. Lokasi dan konsep sesi disesuaikan langsung antara cosplayer dan kameko via obrolan setelah pembayaran.",
    color: "amber",
  },
];

const colorMap: Record<string, string> = {
  purple: "bg-purple-50 border-purple-200 text-purple-700",
  blue: "bg-blue-50 border-blue-200 text-blue-700",
  pink: "bg-pink-50 border-pink-200 text-pink-700",
  amber: "bg-amber-50 border-amber-200 text-amber-700",
};

export function WhyKamecos() {
  return (
    <section id="mengapa" className="py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-4">
        <div className="mb-12 text-center">
          <div className="flex items-center justify-center gap-2 mb-4">
            <div className="h-10 w-10 rounded-full bg-gradient-to-r from-white to-blue-200 text-blue-900 border border-blue-200 flex items-center justify-center">
              <span className="text-lg">💫</span>
            </div>
            <h2 className="text-3xl font-bold tracking-tight">Mengapa Memilih Kamecos?</h2>
          </div>
          <p className="text-muted-foreground">
            Platform yang dibuat khusus untuk komunitas cosplay dan kameko di Indonesia.
          </p>
        </div>

        <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-4">
          {features.map((f, i) => {
            const colorClass = colorMap[f.color];
            return (
              <div
                key={f.title}
                className={`p-8 rounded-2xl border ${colorClass} bg-white transition-all hover:shadow-lg hover:shadow-purple-50/50 hover:border-primary/50`}
              >
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white shadow-sm mb-6">
                  <f.icon className="h-6 w-6" aria-hidden="true" />
                </div>
                <h3 className="font-bold text-lg mb-3">{f.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {f.desc}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
