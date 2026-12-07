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
  purple: "bg-purple-500/10 border-purple-400/30 text-purple-300",
  blue: "bg-sky-500/10 border-sky-400/30 text-sky-300",
  pink: "bg-pink-500/10 border-pink-400/30 text-pink-300",
  amber: "bg-amber-500/10 border-amber-400/30 text-amber-300",
};

export function WhyKamecos() {
  return (
    <div className="py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-4">
        <div className="mb-12 text-center">
          <div className="flex items-center justify-center gap-2 mb-4">
            <div className="text-white flex items-center justify-center">
            </div>
            <h2 className="text-3xl font-bold tracking-tight">Mengapa Memilih Kamecos ?</h2>
          </div>
          <p className="text-muted-foreground">
            Platform yang dibuat khusus untuk komunitas cosplay dan kameko di Indonesia.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f) => {
            const colorClass = colorMap[f.color];
            return (
              <div
                key={f.title}
                className={`plx-rise p-8 rounded-2xl border ${colorClass} transition-all hover:shadow-lg hover:shadow-purple-900/30 hover:border-primary/50`}
              >
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 border border-white/10 mb-6">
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
    </div>
  );
}
