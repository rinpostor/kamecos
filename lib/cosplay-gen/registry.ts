import { mockProvider } from "./providers/mock";
import { openaiCompatibleProvider } from "./providers/openai-compatible";
import type { ImageProvider } from "./types";

/**
 * Registry Provider — pilih provider aktif via environment variable.
 *
 * COSPLAY_PROVIDER=mock | fal | replicate | custom
 *
 * Tambah provider baru:
 * 1. Buat file di providers/<nama>.ts implementasikan ImageProvider
 * 2. Import & daftarkan di sini
 */

const providerMap: Record<string, () => ImageProvider> = {
  mock: () => mockProvider,
  "openai-compatible": () => openaiCompatibleProvider,
  // fal: () => falProvider,      // TODO: implement Fal.ai provider
  // replicate: () => replicateProvider, // TODO: implement Replicate provider
  // custom: () => customProvider, // TODO: implement custom API provider
};

function getProviderId(): string {
  const env = process.env.COSPLAY_PROVIDER?.toLowerCase().trim();
  // Production wajib memilih provider secara eksplisit. Default diam-diam ke
  // mock berarti gambar palsu (dan kredit terpotong untuk hasil tidak nyata).
  if (!env) {
    if (isProduction()) {
      throw new Error(
        "Cosplay provider not configured: set COSPLAY_PROVIDER (mis. openai-compatible) di environment production."
      );
    }
    return "mock";
  }
  return env;
}

function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

const cachedProvider: ImageProvider | null = null;

/**
 * Dapatkan provider aktif (singleton).
 * Dipanggil oleh Edge Function / Server Action saat generate.
 */
export function getActiveProvider(): ImageProvider {
  if (cachedProvider) return cachedProvider;

  const id = getProviderId();
  const factory = providerMap[id];

  if (!factory) {
    if (isProduction()) {
      throw new Error(
        `Cosplay provider not configured: COSPLAY_PROVIDER="${id}" tidak dikenal. Pilihan: ${Object.keys(providerMap).join(", ")}.`
      );
    }
    console.warn(`[cosplay-gen] Provider "${id}" tidak dikenal, fallback ke mock`);
    return mockProvider;
  }

  const provider = factory();

  if (!provider.isConfigured()) {
    // Fail-closed di production: jangan menagih kredit untuk output mock.
    if (isProduction()) {
      throw new Error(
        `Cosplay provider not configured: provider "${id}" belum punya API key/konfigurasi valid. Perbaiki environment, jangan fallback ke mock.`
      );
    }
    console.warn(`[cosplay-gen] Provider "${id}" belum dikonfigurasi, fallback ke mock`);
    return mockProvider;
  }

  console.log(`[cosplay-gen] Provider aktif: ${provider.label} (${provider.id})`);
  return provider;
}

/**
 * Reset cache (untuk testing / hot-reload env).
 */
export function resetProviderCache(): void {
  // cachedProvider = null; // tidak perlu reset karena tidak pakai cache global
}

/**
 * Daftar provider yang terdaftar (untuk admin UI / debugging).
 */
export function listRegisteredProviders(): Array<{ id: string; label: string; configured: boolean }> {
  return Object.entries(providerMap).map(([id, factory]) => {
    const provider = factory();
    return { id, label: provider.label, configured: provider.isConfigured() };
  });
}