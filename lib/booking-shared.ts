export const SERVICE_FEE_RATE = 0.05;

export type BookingStatus =
  | "menunggu_konfirmasi"
  | "dikonfirmasi"
  | "dibayar"
  | "pemotretan"
  | "selesai"
  | "dibatalkan"
  | "direfund"
  | "refund_diproses"
  | "dikembalikan";

export type PaymentStatus = "menunggu" | "bayar_dp" | "lunas" | "direfund";

export type BookingRole = "cosplayer" | "kameko" | "admin";

export function calcBookingFees(totalAmount: number) {
  const serviceFee = Math.round(totalAmount * SERVICE_FEE_RATE);
  const kamekoPayout = totalAmount - serviceFee;
  return { serviceFee, kamekoPayout };
}

export type BookingPackageOption = {
  /** id baris packages (uuid) — null jika paket contoh/seed tanpa kolom DB */
  packageId: string | null;
  /** Key untuk form radio (slug/ID) */
  key: string;
  /** Value untuk form radio (slug/ID) */
  value: string;
  /** Nama paket */
  name: string;
  /** Label tampilan */
  label: string;
  /** Harga dalam rupiah */
  price: number;
  /** Harga numeric (alias) */
  priceNum: number;
  /** Harga formatted label */
  priceLabel: string;
  /** Deskripsi singkat */
  desc: string;
  /** Deskripsi lengkap (alias) */
  description: string;
  /** Fitur-fitur paket */
  features: string[];
};

export function formatIdr(value: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

export const BOOKING_STATUS_LABEL: Record<string, string> = {
  menunggu_konfirmasi: "Menunggu konfirmasi",
  dikonfirmasi: "Dikonfirmasi",
  dibayar: "Dibayar",
  pemotretan: "Pemotretan",
  selesai: "Selesai",
  dibatalkan: "Dibatalkan",
  direfund: "Direfund",
  refund_diproses: "Refund diproses",
  dikembalikan: "Dikembalikan",
};

export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  menunggu: "Menunggu pembayaran",
  bayar_dp: "DP dibayar",
  lunas: "Lunas",
  direfund: "Direfund",
};

export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  transfer: "Transfer bank",
  ewallet: "E-Wallet",
  va: "Virtual Account",
};

export function formatBookingStatus(status: string) {
  return BOOKING_STATUS_LABEL[status] ?? status;
}

export function formatPaymentStatus(status: string) {
  return PAYMENT_STATUS_LABEL[status] ?? status;
}

export function formatPaymentMethod(method: string | null | undefined) {
  if (!method) return "-";
  return PAYMENT_METHOD_LABEL[method] ?? method;
}

export function formatDateId(dateStr: string | null | undefined) {
  if (!dateStr) return "-";
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

export function formatTimeRange(
  start?: string | null,
  end?: string | null
): string {
  const s = start ? String(start).slice(0, 5) : "";
  const e = end ? String(end).slice(0, 5) : "";
  if (s && e) return `${s}–${e} WIB`;
  if (s) return `${s} WIB`;
  return "Waktu fleksibel";
}

export function isActiveBookingStatus(status: string) {
  return !["dibatalkan", "direfund", "dikembalikan"].includes(status);
}

export function isTerminalBookingStatus(status: string) {
  return ["selesai", "dibatalkan", "direfund", "dikembalikan"].includes(status);
}

/**
 * Status yang TIDAK mengunci slot jadwal. Selaras dengan partial unique index
 * `uq_bookings_active_slot` (migrasi 0021): 'selesai' tetap mengunci slot
 * (sesi sudah terjadi di jam itu), hanya batal/refund yang membebaskan.
 * 'batal' adalah nilai enum lama yang masih dipakai aksi admin.
 */
export const SLOT_RELEASING_STATUSES = ["dibatalkan", "direfund", "dikembalikan", "batal"] as const;

export function isSlotReleasingStatus(status: string): boolean {
  return (SLOT_RELEASING_STATUSES as readonly string[]).includes(status);
}

/**
 * order_id Midtrans: unik per percobaan checkout supaya retry tidak collide
 * (Midtrans menolak order_id yang sudah dipakai transaksi lain).
 * Format: KMC-<8 hex booking>-<timestamp base36>. Maks 50 char (batas Midtrans).
 */
export function createMidtransOrderId(bookingId: string): string {
  const short = bookingId.replace(/-/g, "").slice(0, 8).toUpperCase();
  const ts = Date.now().toString(36).toUpperCase();
  return `KMC-${short}-${ts}`;
}

/** Ekstrak 8 hex pertama booking id dari order_id pola KMC-XXXXXXXX-... */
export function midtransOrderBookingShort(orderId: string): string | null {
  const m = /^KMC-([0-9A-F]{8})-/i.exec(orderId.trim());
  return m ? m[1].toLowerCase() : null;
}

export type BookingActionDef = {
  to: BookingStatus;
  label: string;
  roles: BookingRole[];
  variant?: "default" | "secondary" | "outline" | "destructive";
  description?: string;
  confirm?: string;
};

export const BOOKING_TRANSITIONS: Record<string, BookingActionDef[]> = {
  menunggu_konfirmasi: [
    {
      to: "dikonfirmasi",
      label: "Terima booking",
      roles: ["kameko"],
      description: "Setujui permintaan booking dari cosplayer.",
    },
    {
      to: "dibatalkan",
      label: "Tolak booking",
      roles: ["kameko"],
      variant: "destructive",
      confirm: "Tolak booking ini? Status akan menjadi dibatalkan.",
    },
    {
      to: "dibatalkan",
      label: "Batalkan permintaan",
      roles: ["cosplayer"],
      variant: "outline",
      confirm: "Batalkan permintaan booking ini?",
    },
  ],
  dikonfirmasi: [
    {
      to: "dibayar",
      label: "Tandai sudah dibayar",
      roles: ["cosplayer"],
      description:
        "Konfirmasi bahwa pembayaran penuh sudah dilakukan sesuai instruksi.",
    },
    {
      to: "dibatalkan",
      label: "Batalkan booking",
      roles: ["cosplayer", "kameko"],
      variant: "outline",
      confirm: "Batalkan booking yang sudah dikonfirmasi ini?",
    },
  ],
  dibayar: [
    {
      to: "pemotretan",
      label: "Mulai sesi pemotretan",
      roles: ["kameko"],
      description: "Tandai bahwa sesi pemotretan sedang berlangsung.",
    },
    {
      to: "refund_diproses",
      label: "Ajukan refund",
      roles: ["cosplayer", "kameko"],
      variant: "outline",
      confirm: "Ajukan proses refund untuk booking ini?",
    },
  ],
  pemotretan: [
    {
      to: "selesai",
      label: "Tandai sesi selesai",
      roles: ["kameko", "cosplayer"],
      description: "Konfirmasi bahwa sesi dan penyerahan sesuai kesepakatan selesai.",
    },
  ],
  refund_diproses: [
    {
      to: "dikembalikan",
      label: "Tandai dana dikembalikan",
      roles: ["kameko", "admin"],
      variant: "secondary",
    },
    {
      to: "direfund",
      label: "Selesaikan refund",
      roles: ["kameko", "admin"],
      variant: "secondary",
    },
  ],
  selesai: [],
  dibatalkan: [],
  direfund: [],
  dikembalikan: [],
};

export function getAllowedBookingActions(
  status: string,
  viewerRole: BookingRole | string | null | undefined
): BookingActionDef[] {
  const actions = BOOKING_TRANSITIONS[status] ?? [];
  if (!viewerRole) return [];
  return actions.filter((a) => a.roles.includes(viewerRole as BookingRole));
}

export function canTransitionBooking(
  from: string,
  to: string,
  viewerRole: BookingRole | string | null | undefined
): boolean {
  return getAllowedBookingActions(from, viewerRole).some((a) => a.to === to);
}

export const BOOKING_STATUS_STEPS: BookingStatus[] = [
  "menunggu_konfirmasi",
  "dikonfirmasi",
  "dibayar",
  "pemotretan",
  "selesai",
];

export function getBookingStepIndex(status: string): number {
  const idx = BOOKING_STATUS_STEPS.indexOf(status as BookingStatus);
  if (idx >= 0) return idx;
  if (status === "dibatalkan") return -2;
  if (status === "refund_diproses" || status === "direfund" || status === "dikembalikan")
    return -3;
  return -1;
}

export function isValidDateString(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00`);
  if (Number.isNaN(d.getTime())) return false;
  const [y, m, day] = v.split("-").map(Number);
  return d.getFullYear() === y && d.getMonth() + 1 === m && d.getDate() === day;
}

export function isPastDate(v: string): boolean {
  if (!isValidDateString(v)) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const d = new Date(`${v}T00:00:00`);
  return d < today;
}

export function normalizeTimeInput(v: string | null | undefined): string | null {
  if (!v) return null;
  const s = String(v).trim();
  if (!s) return null;
  const m = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(s);
  if (!m) return null;
  return `${m[1]}:${m[2]}:${m[3] ?? "00"}`;
}

export function compareTimes(a: string, b: string): number {
  // expects normalized HH:MM:SS
  return a.localeCompare(b);
}

export function isValidTimeRange(
  start: string | null | undefined,
  end: string | null | undefined
): { ok: boolean; reason?: string } {
  const s = start ? normalizeTimeInput(start) : null;
  const e = end ? normalizeTimeInput(end) : null;
  if (start && !s) return { ok: false, reason: "Format jam mulai tidak valid." };
  if (end && !e) return { ok: false, reason: "Format jam selesai tidak valid." };
  // End time is now optional. Only validate if both are provided.
  if (s && e && compareTimes(e, s) <= 0) {
    return { ok: false, reason: "Jam selesai harus setelah jam mulai." };
  }
  return { ok: true };
}

export function timesOverlap(
  aStart: string | null | undefined,
  aEnd: string | null | undefined,
  bStart: string | null | undefined,
  bEnd: string | null | undefined
): boolean {
  const as = aStart ? normalizeTimeInput(aStart) : null;
  const ae = aEnd ? normalizeTimeInput(aEnd) : null;
  const bs = bStart ? normalizeTimeInput(bStart) : null;
  const be = bEnd ? normalizeTimeInput(bEnd) : null;
  // if any side has no specific range, treat as occupying the day (conservative)
  if (!as || !ae || !bs || !be) return true;
  return compareTimes(as, be) < 0 && compareTimes(bs, ae) < 0;
}

export type BookingBadgeVariant = "default" | "secondary" | "outline" | "destructive";

export function bookingStatusBadgeVariant(status: string): BookingBadgeVariant {
  switch (status) {
    case "menunggu_konfirmasi":
      return "secondary";
    case "dikonfirmasi":
    case "dibayar":
    case "pemotretan":
      return "default";
    case "selesai":
      return "outline";
    case "dibatalkan":
    case "direfund":
    case "dikembalikan":
      return "destructive";
    case "refund_diproses":
      return "secondary";
    default:
      return "outline";
  }
}

export function formatRupiah(n: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);
}
