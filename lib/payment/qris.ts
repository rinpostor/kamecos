import "server-only";

import {
  convertStaticToDynamic,
  renderQrSvg,
  validateQris,
  type MerchantInfo,
} from "@qris-dinamis/core";

/**
 * QRIS statis -> QRIS dinamis.
 *
 * Konsep: Kamecos memakai satu QRIS STATIS milik merchant (ditarik dari
 * mobile banking bank yang dipakai). Setiap booking dikonversi jadi QRIS
 * DINAMIS: nominal terkunci di dalam QR (Tag 54) sehingga pengguna tidak
 * salah ketik nominal, dan routing uang tetap ke merchant karena NMID serta
 * acquirer tidak berubah.
 *
 * Batas penting: ini BUKAN payment gateway. Tidak ada webhook dan Kamecos
 * tidak menerima notifikasi pembayaran dari bank. Verifikasi tetap manual
 * (pemesan menekan tombol konfirmasi). Yang Improves adalah UX: pengguna
 * tinggal scan, nominal sudah benar.
 *
 * Konfigurasi lewat environment variable:
 *   QRIS_STATIC_PAYLOAD  = string QRIS statis dari bank (wajib untuk aktif)
 *   QRIS_MERCHANT_LABEL  = label merchant untuk tampilan (opsional)
 *
 * Kalau QRIS_STATIC_PAYLOAD belum diisi atau tidak valid, semua fungsi di
 * sini gagal dengan aman dan UI jatuh kembali ke instruksi transfer manual.
 */

export const QRIS_GATEWAY = "qris" as const;

export type QrisFailureReason =
  | "not_configured"
  | "invalid_static"
  | "invalid_amount"
  | "render_failed";

export type QrisBuildResult =
  | {
      ok: true;
      /** Payload QRIS dinamis (string yang di-encode jadi QR). */
      payload: string;
      /** SVG siap render, sudah disanitasi. */
      svg: string;
      merchant: MerchantInfo;
      /** Nominal dalam rupiah, sudah dibulatkan. */
      amount: number;
      /** Referensi transaksi yang ikut ditanam di Tag 62-01. */
      reference: string | null;
    }
  | {
      ok: false;
      reason: QrisFailureReason;
      message: string;
    };

const BILL_NUMBER_MAX = 25;

let cachedStatic: { payload: string; valid: boolean; isDynamic: boolean; message: string } | null = null;

/** Ambil payload QRIS statis dari environment. Null kalau belum dikonfigurasi. */
export function getQrisStaticPayload(): string | null {
  const raw = process.env.QRIS_STATIC_PAYLOAD?.trim();
  return raw ? raw : null;
}

/** True kalau QRIS dinamis siap dipakai. */
export function isQrisConfigured(): boolean {
  return getQrisStaticPayload() !== null;
}

/** Label merchant untuk ditampilkan di UI. Falls back ke nama statis QRIS. */
export function getQrisMerchantLabel(): string | null {
  const label = process.env.QRIS_MERCHANT_LABEL?.trim();
  if (label) return label;
  const payload = getQrisStaticPayload();
  if (!payload) return null;
  const parsed = validateQris(payload, { skipCrcCheck: true });
  return parsed.merchant?.name ?? null;
}

/**
 * Validasi payload statis sekali saja per proses server.
 * Hasilnya di-cache supaya tidak dihitung ulang tiap request.
 */
function inspectStaticPayload(payload: string) {
  if (!cachedStatic || cachedStatic.payload !== payload) {
    const parsed = validateQris(payload);
    cachedStatic = {
      payload,
      valid: parsed.valid,
      isDynamic: parsed.isDynamic,
      message: parsed.errors.join("; "),
    };
  }
  return cachedStatic;
}

/**
 * Cegah SVG dari library pernah dipakai untuk menyisipkan markup berbahaya.
 * SVG hasil renderQrSvg hanya berisi <svg> dan <path>, tapi environment
 * variable bisa berisi apa saja sehingga pemeriksaannya dibuat berlapis.
 */
function isSafeSvg(svg: string): boolean {
  const trimmed = svg.trim();
  if (!trimmed.startsWith("<svg")) return false;
  if (/<\s*script/i.test(trimmed)) return false;
  if (/\son[a-z]+\s*=/i.test(trimmed)) return false;
  if (/javascript:/i.test(trimmed)) return false;
  if (/href\s*=\s*["']?\s*https?:/i.test(trimmed)) return false;
  return true;
}

/**
 * Bangun QRIS dinamis untuk satu nominal.
 *
 * @param amount Nominal dalam rupiah. Berasal dari server (baris payments), bukan input user.
 * @param reference Referensi transaksi, mis. KMC-XXXX-XXXX. Ditanam di Tag 62-01.
 */
export async function buildQrisPayment(params: {
  amount: number;
  reference?: string | null;
}): Promise<QrisBuildResult> {
  const staticPayload = getQrisStaticPayload();
  if (!staticPayload) {
    return {
      ok: false,
      reason: "not_configured",
      message: "QRIS statis belum dikonfigurasi. Isi QRIS_STATIC_PAYLOAD di .env.local.",
    };
  }

  const inspected = inspectStaticPayload(staticPayload);
  if (!inspected.valid) {
    return {
      ok: false,
      reason: "invalid_static",
      message: `QRIS statis tidak valid: ${inspected.message || "struktur atau CRC tidak sesuai"}`,
    };
  }
  if (inspected.isDynamic) {
    return {
      ok: false,
      reason: "invalid_static",
      message:
        "QRIS_STATIC_PAYLOAD berisi QRIS dinamis. Yang dipakai harus QRIS statis dari bank.",
    };
  }

  // Nominal rupiah tidak mungkin pecahan. Library hanya menolak amount <= 0,
  // jadi pembulatan dilakukan di sini sebelum validasi.
  const amount = Math.round(Number(params.amount));
  if (!Number.isFinite(amount) || amount <= 0) {
    return {
      ok: false,
      reason: "invalid_amount",
      message: "Nominal pembayaran tidak valid.",
    };
  }

  const reference = params.reference?.trim() ? params.reference.trim().slice(0, BILL_NUMBER_MAX) : null;

  try {
    const converted = convertStaticToDynamic(staticPayload, {
      amount,
      ...(reference
        ? { additionalData: { billNumber: reference } }
        : {}),
    });

    const svg = await renderQrSvg(converted.dynamicQris, { width: 320, margin: 2 });
    if (!isSafeSvg(svg)) {
      return {
        ok: false,
        reason: "render_failed",
        message: "SVG QR tidak lolos pemeriksaan keamanan.",
      };
    }

    return {
      ok: true,
      payload: converted.dynamicQris,
      svg,
      merchant: converted.merchant,
      amount,
      reference,
    };
  } catch (error) {
    return {
      ok: false,
      reason: "render_failed",
      message:
        error instanceof Error
          ? `Gagal membuat QRIS dinamis: ${error.message}`
          : "Gagal membuat QRIS dinamis.",
    };
  }
}
