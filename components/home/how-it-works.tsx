import { Search, CalendarCheck, ImageDown, MessageSquare } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";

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
  purple: "bg-purple-100 text-purple-600 border-purple-200",
  blue: "bg-blue-100 text-blue-600 border-blue-200",
  pink: "bg-pink-100 text-pink-600 border-pink-200",
  indigo: "bg-indigo-100 text-indigo-600 border-indigo-200",
};

export function HowItWorks() {
  return (
    <section id="cara-kerja" className="py-20 sm:py-24 border-b border-purple-100">
      <div className="mx-auto max-w-6xl px-4">
        <div className="mb-12 text-center">
          <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
            Cara Kerja Kamecos
          </h2>
          <p className="mt-2 text-muted-foreground">
            Dari cari fotografer sampai terima foto — empat langkah sederhana.
          </p>
        </div>

        <div className="grid gap-8 md:grid-cols-4">
          {steps.map((s, i) => {
            const colorClass = colorMap[s.color];
            return (
              <Card key={s.title} className={`p-8 rounded-2xl border ${colorClass} bg-white flex flex-col items-center text-center hover:shadow-lg hover:shadow-purple-50/50 transition-all`}>
                <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${colorClass} mb-6`}>
                  <s.icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 h-6 w-6 rounded-full bg-gradient-to-r from-white to-blue-200 text-blue-900 border border-blue-200 flex items-center justify-center text-xs font-bold">
                  {i + 1}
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
    </section>
  );
}
