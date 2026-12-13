import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  allowedDevOrigins: ["192.168.1.20", "localhost"],
  experimental: {
    serverActions: {
      bodySizeLimit: "16mb",
    },
    // Ada proxy (middleware), jadi body request di-buffer dulu. Default 10 MB
    // memotong unggahan bukti bayar sebelum server action bisa menolak dengan
    // pesan yang jelas.
    proxyClientMaxBodySize: "16mb",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  headers() {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "") ?? "";
    const supabaseHost = supabaseUrl ? new URL(supabaseUrl).hostname : "";
    // snap.js Midtrans disuntik dari app.(sandbox.)midtrans.com (lihat
    // lib/payment/midtrans-client.ts) — script-src wajib memuat keduanya.
    const midtransScript = "https://app.midtrans.com https://app.sandbox.midtrans.com";
    // React dev butuh eval() untuk rekonstruksi callstack; jangan pernah di production.
    const cspScriptSrc =
      "'self' 'unsafe-inline' " +
      (process.env.NODE_ENV === "production" ? "" : "'unsafe-eval' ") +
      (supabaseHost ? `https://${supabaseHost} ` : "") +
      "https://*.supabase.co wss://*.supabase.co https://*.vercel-insights.com " +
      "https://va.vercel-scripts.com " +
      midtransScript;
    const cspConnectSrc =
      "'self' " +
      (supabaseHost ? `https://${supabaseHost} ` : "") +
      "wss://*.supabase.co https://api.midtrans.com https://api.sandbox.midtrans.com " +
      "https://app.midtrans.com https://app.sandbox.midtrans.com " +
      "https://*.vercel-insights.com";
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "Content-Security-Policy",
            value: `default-src 'self'; script-src ${cspScriptSrc}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src ${cspConnectSrc}; frame-src 'self' https://app.sandbox.midtrans.com https://app.midtrans.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'`,
          },
          { key: "X-Frame-Options", value: "deny" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=(self https://payments.stripe.com)",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
