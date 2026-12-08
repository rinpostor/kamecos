/**
 * Dummy/manual payment (sementara).
 * Pakai nomor rekening statis dulu; nanti saat payment gateway dipilih,
 * ganti implementasi/provider di modul pembayaran tanpa mengubah alur UI utama.
 */

export type DummyBankAccount = {
  bank: string;
  accountNumber: string;
  accountName: string;
};

export const DUMMY_PAYMENT_PROVIDER = "dummy_bank_transfer" as const;

export const DUMMY_BANK_ACCOUNTS: DummyBankAccount[] = [
  { bank: "BCA", accountNumber: "1234567890", accountName: "KAMECOS INDONESIA" },
  { bank: "Mandiri", accountNumber: "0987654321", accountName: "KAMECOS INDONESIA" },
  { bank: "BNI", accountNumber: "1122334455", accountName: "KAMECOS INDONESIA" },
];

export const DUMMY_PAYMENT_NOTE =
  "Ini pembayaran dummy/manual via nomor rekening. Transfer sesuai nominal lalu konfirmasi. Nanti akan diganti integrasi payment gateway.";

export function createPaymentRef(bookingId: string) {
  const short = bookingId.replace(/-/g, "").slice(0, 8).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  const ts = Date.now().toString(36).toUpperCase().slice(-4);
  return `KMC-${short}-${ts}${rand}`;
}

export function isDummyRef(ref: string | null | undefined) {
  return !!ref && /^KMC-/i.test(ref);
}

/**
 * Jalur pembayaran dummy/manual hanya untuk demo.
 * Nonaktif di production kecuali KAMECOS_DEMO_PAYMENTS=1 (mis. staging demo).
 */
export function isDummyPaymentEnabled(): boolean {
  if (process.env.KAMECOS_DEMO_PAYMENTS === "1") return true;
  return process.env.NODE_ENV !== "production";
}

export function getDummyInstructions() {
  return {
    provider: DUMMY_PAYMENT_PROVIDER,
    banks: DUMMY_BANK_ACCOUNTS,
    note: DUMMY_PAYMENT_NOTE,
  };
}
