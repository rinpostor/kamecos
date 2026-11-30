import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { WhatsAppFloat } from "@/components/site/whatsapp-float";
import { SpeedInsights } from "@vercel/speed-insights/next";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://kamecos.local"),
  title: {
    default: "Kamecos — Marketplace Fotografer Cosplay",
    template: "%s | Kamecos",
  },
  description:
    "Kamecos menghubungkan cosplayer dan fotografer (Kameko). Jelajahi, booking, dan kelola sesi pemotretan cosplay di satu tempat.",
  openGraph: {
    type: "website",
    siteName: "Kamecos",
    title: "Kamecos — Marketplace Fotografer Cosplay",
    description:
      "Kamecos menghubungkan cosplayer dan fotografer (Kameko). Jelajahi, booking, dan kelola sesi pemotretan cosplay di satu tempat.",
    locale: "id_ID",
  },
  twitter: {
    card: "summary_large_image",
    title: "Kamecos — Marketplace Fotografer Cosplay",
    description:
      "Kamecos menghubungkan cosplayer dan fotografer (Kameko). Jelajahi, booking, dan kelola sesi pemotretan cosplay di satu tempat.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`${geistSans.variable} ${geistMono.variable}`}>
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <body className="min-h-dvh flex flex-col font-sans antialiased">
        <Suspense fallback={<div className="h-16 border-b bg-background" />}>
          <SiteHeader />
        </Suspense>
        <main className="flex-1 bg-transparent">{children}</main>
        <SiteFooter />
        <WhatsAppFloat />
        <SpeedInsights />
      </body>
    </html>
  );
}