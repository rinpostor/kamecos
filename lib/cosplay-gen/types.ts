/**
 * KONTRAK PROVIDER GENERASI GAMBAR (provider-agnostic).
 *
 * Konsep: Kamecos TIDAK mengikat diri ke satu vendor AI. Semua provider
 * (Fal.ai, Replicate, OpenAI, provider lokal yang Anda beli, dll) diakses
 * lewat interface `ImageProvider` di bawah. Menambah provider baru = menulis
 * satu file adapter yang mengimplementasikan interface ini + mendaftarkannya
 * di registry. UI, alur kredit, dan database TIDAK perlu berubah.
 *
 * Aturan penting:
 *  - Semua nilai uang dalam RUPIAH integer (bukan float).
 *  - Provider TIDAK boleh menyentuh database. Ia hanya menerima input dan
 *    mengembalikan hasil (bytes/URL) atau melempar error bertipe.
 *  - Rahasia (API key) hanya dibaca di sisi server dari process.env.
 *  - Jangan log API key / signed URL mentah.
 */

/** Gaya/katalog yang ditawarkan ke cosplayer. */
export type CosplayStyle = {
  id: string;
  /** Slug stabil untuk URL & kode. */
  slug: string;
  /** Nama tampil, mis. "Anime Fantasy". */
  name: string;
  /** Deskripsi singkat untuk kartu pilihan. */
  description: string | null;
  /** Prompt template. Gunakan placeholder {subject} bila perlu. */
  promptTemplate: string;
  /** Negative prompt opsional (apa yang harus dihindari). */
  negativePrompt: string | null;
  /** Path gambar contoh gaya di storage (opsional). */
  previewImagePath: string | null;
  /** Harga kredit (rupiah) per generate untuk gaya ini. */
  creditCost: number;
  isActive: boolean;
  sortOrder: number;
};

/** Permintaan satu kali generate. */
export type GenerationRequest = {
  /** ID job di tabel cosplay_generations (untuk korelasi & log). */
  jobId: string;
  /** Path objek foto input di bucket privat (bukan URL publik). */
  inputImagePath: string;
  /**
   * Bytes foto input yang sudah dibaca server. Adapter boleh memakai bytes
   * ini atau mengunduh sendiri dari inputImagePath (disarankan pakai bytes
   * agar tidak perlu kredensial storage di adapter).
   */
  inputImageBytes: Uint8Array;
  /** Mime type foto input, mis. "image/jpeg". */
  inputMimeType: string;
  /** Prompt final yang sudah dirakit dari style + preferensi user. */
  prompt: string;
  negativePrompt?: string | null;
  /** Seed opsional untuk hasil yang dapat direproduksi. */
  seed?: number | null;
  /** Jumlah variasi yang diminta (maksimum ditentukan lapisan pemanggil). */
  variants?: number;
  /** Nama model spesifik yang ingin dipakai (opsional, tergantung provider). */
  model?: string | null;
  /** Batas waktu milidetik untuk operasi provider. */
  timeoutMs?: number;
};

/** Satu gambar hasil. */
export type GeneratedImage = {
  /** Bytes gambar (adapter yang mengunduh dari URL provider). */
  bytes: Uint8Array;
  /** Mime type hasil, mis. "image/png". */
  mimeType: string;
  /** Seed yang benar-benar dipakai provider (bila dikembalikan). */
  seed?: number | null;
  /** Metadata bebas dari provider (tanpa rahasia). */
  meta?: Record<string, unknown>;
};

/** Hasil sukses satu job. */
export type GenerationResult = {
  images: GeneratedImage[];
  /** Nama provider yang menjalankan (untuk audit), mis. "fal", "mock". */
  provider: string;
  /** Nama model yang dipakai, mis. "fal-ai/nano-banana-2". */
  model: string | null;
  /** Biaya aktual dari provider bila dilaporkan (USD sen atau rupiah), opsional. */
  providerCostUsd?: number | null;
  /** Durasi eksekusi milidetik (untuk metrik). */
  durationMs?: number;
};

/** Kode error yang stabil — UI memetakan ini ke pesan ramah. */
export type GenerationErrorCode =
  /** Provider belum dikonfigurasi (API key/env kosong). */
  | "not_configured"
  /** Input tidak valid (foto rusak/terlalu besar/format salah). */
  | "invalid_input"
  /** Ditolak filter keamanan provider (NSFW dsb). */
  | "content_rejected"
  /** Kredit user habis. */
  | "insufficient_credit"
  /** Provider sedang gangguan / rate limit. */
  | "provider_unavailable"
  /** Timeout. */
  | "timeout"
  /** Error tak terduga. */
  | "internal";

/** Error bertipe dari provider — jangan melempar Error generik. */
export class GenerationError extends Error {
  readonly code: GenerationErrorCode;
  readonly retryable: boolean;
  readonly detail?: string;

  constructor(
    code: GenerationErrorCode,
    message: string,
    options?: { retryable?: boolean; detail?: string }
  ) {
    super(message);
    this.name = "GenerationError";
    this.code = code;
    this.retryable = options?.retryable ?? false;
    this.detail = options?.detail;
  }
}

/**
 * Interface yang harus diimplementasikan setiap provider.
 *
 * Implementasi contoh yang diharapkan:
 *  - providers/mock.ts      → untuk development tanpa API (mengembalikan
 *                             gambar placeholder). Wajib ada.
 *  - providers/generic-http.ts → adapter generik yang endpoint/format-nya
 *                             dikonfigurasi lewat env. Dipakai untuk provider
 *                             yang API-nya sederhana (POST multipart/JSON →
 *                             balas URL gambar).
 *  - providers/<vendor>.ts  → adapter khusus bila API vendor kompleks
 *                             (polling, signature, dsb).
 */
export type ImageProvider = {
  /** Id stabil, mis. "mock", "fal", "replicate", "generic-http". */
  readonly id: string;
  /** Nama tampil untuk admin/audit. */
  readonly label: string;
  /** True bila env yang dibutuhkan sudah lengkap. */
  isConfigured(): boolean;
  /** Jalankan satu generate. Lempar GenerationError bila gagal. */
  generate(request: GenerationRequest): Promise<GenerationResult>;
};

/** Status job generasi di database. */
export type GenerationStatus =
  | "pending"
  | "processing"
  | "succeeded"
  | "failed"
  | "refunded";

/** Batas ukuran foto input yang diterima (byte). */
export const MAX_INPUT_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

/** Mime type foto input yang diterima. */
export const ALLOWED_INPUT_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

/** Jumlah variasi maksimum per job (mencegah biaya membengkak). */
export const MAX_VARIANTS_PER_JOB = 4;
