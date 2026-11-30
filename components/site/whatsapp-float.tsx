/*
  Bubble WhatsApp Customer Service.
  - Nomor: 082377714110 -> wa.me/6282377714110 (format internasional).
  - Murni presentasi + tautan eksternal, tidak butuh client JS.
  - Ditempatkan di RootLayout agar tampil di semua halaman.
*/
const WHATSAPP_URL =
  "https://wa.me/6282377714110?text=" +
  encodeURIComponent("Halo CS Kamecos, saya butuh bantuan.");

function WhatsAppGlyph({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={className}
      fill="currentColor"
    >
      <path d="M16.04 3C9.02 3 3.32 8.7 3.32 15.72c0 2.24.59 4.43 1.71 6.36L3 29l7.13-1.87a12.66 12.66 0 0 0 5.91 1.5h.01c7.01 0 12.72-5.7 12.72-12.72 0-3.4-1.32-6.6-3.73-9A12.65 12.65 0 0 0 16.04 3Zm0 23.26h-.01a10.5 10.5 0 0 1-5.35-1.46l-.38-.23-3.98 1.04 1.06-3.88-.25-.4a10.5 10.5 0 0 1-1.61-5.61c0-5.81 4.73-10.54 10.53-10.54 2.82 0 5.46 1.1 7.45 3.09a10.47 10.47 0 0 1 3.08 7.45c0 5.82-4.73 10.54-10.54 10.54Zm5.78-7.89c-.32-.16-1.87-.92-2.16-1.03-.29-.1-.5-.16-.71.16-.21.32-.82 1.03-1 1.24-.19.21-.37.24-.68.08-.32-.16-1.34-.49-2.55-1.57-.94-.84-1.58-1.88-1.76-2.2-.18-.32-.02-.49.14-.65.14-.14.32-.37.47-.55.16-.18.21-.32.32-.53.1-.21.05-.4-.03-.55-.08-.16-.71-1.71-.97-2.34-.26-.62-.52-.53-.71-.54l-.61-.01c-.21 0-.55.08-.84.4-.29.32-1.1 1.08-1.1 2.63s1.13 3.05 1.29 3.26c.16.21 2.22 3.39 5.38 4.76.75.32 1.34.52 1.8.66.76.24 1.45.21 1.99.13.61-.09 1.87-.76 2.13-1.5.26-.74.26-1.37.18-1.5-.08-.13-.29-.21-.61-.37Z" />
    </svg>
  );
}

export function WhatsAppFloat() {
  return (
    <a
      href={WHATSAPP_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Hubungi Customer Service Kamecos lewat WhatsApp"
      className="group fixed bottom-5 right-5 z-40 flex items-center gap-3 sm:bottom-6 sm:right-6"
    >
      <span className="pointer-events-none hidden translate-x-2 rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-card-foreground opacity-0 shadow-lg transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 sm:block">
        Butuh bantuan? Chat CS
      </span>
      <span className="flex size-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg shadow-[#25D366]/30 transition-transform duration-200 group-hover:scale-105 group-focus-visible:scale-105 group-focus-visible:outline-2 group-focus-visible:outline-offset-4 group-focus-visible:outline-ring">
        <WhatsAppGlyph className="size-8" />
        <span className="sr-only">WhatsApp</span>
      </span>
    </a>
  );
}
