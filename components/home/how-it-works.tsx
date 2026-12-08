import { Search, CalendarCheck, ImageDown, MessageSquare } from "lucide-react";

import { Card } from "@/components/ui/card";

const steps = [
  {
    icon: Search,
    color: "purple",
    title: "Temukan",
    desc: "Cari fotografer cosplay berdasarkan kota dan gaya foto. Lihat portofolio dan ulasan.",
  },
  {
    icon: CalendarCheck,
    color: "blue",
    title: "Booking & Bayar Penuh",
    desc: "Pilih paket dan tanggal. Harga paket ditetapkan platform dan sama untuk semua paket. Bayar penuh di awal; dana ditahan platform sampai sesi dikonfirmasi. Lokasi dan konsep diskusikan via obrolan setelah pembayaran.",
  },
  {
    icon: ImageDown,
    color: "pink",
    title: "Sesi & Terima Hasil",
    desc: "Sesi pemotretan berlangsung sesuai kesepakatan via obrolan, terima galeri hasil, dan beri ulasan.",
  },
  {
    icon: MessageSquare,
    color: "indigo",
    title: "Obrolan Setelah Bayar",
    desc: "Buka obrolan dengan kameko setelah pembayaran lunas untuk menyelesaikan detail lokasi, konsep, dan kostum.",
  },
];

const colorMap: Record<string, string> = {
  purple: "bg-pink-500/20 text-pink-200 border-pink-300/40",
  blue: "bg-violet-500/20 text-violet-300 border-violet-400/40",
  pink: "bg-pink-500/20 text-pink-300 border-pink-400/40",
  indigo: "bg-violet-500/20 text-violet-300 border-violet-400/40",
};

export function HowItWorks() {
  return (
    <div className="py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-4">
        <div className="mb-12 text-center">
          <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
            Cara Kerja Kamecos
          </h2>
          <p className="mt-2 text-muted-foreground">
            Dari cari fotografer sampai terima foto — empat langkah sederhana.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => {
            const colorClass = colorMap[s.color];
            return (
              <Card key={s.title} className="plx-rise relative p-8 rounded-2xl border border-pink-300/30 bg-card/60 backdrop-blur-sm flex flex-col items-center text-center hover:shadow-lg hover:shadow-black/40 transition-all">
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 h-6 w-6 rounded-full bg-gradient-to-r from-pink-400 to-violet-400 text-primary-foreground border border-pink-200/50 flex items-center justify-center text-xs font-bold">
                  {i + 1}
                </div>
                <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${colorClass} mb-6`}>
                  <s.icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="font-bold text-lg mb-3">{s.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {s.desc}
                </p>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}
