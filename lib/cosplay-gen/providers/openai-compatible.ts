import {
  type ImageProvider,
  type GenerationRequest,
  type GenerationResult,
  type GeneratedImage,
  GenerationError,
  GenerationErrorCode,
} from "../types";

/**
 * OpenAI-Compatible Image Provider (dengan dukungan foto referensi).
 *
 * Memakai dua endpoint sesuai ada/tidaknya foto input:
 *  - Ada foto  -> POST {BASE_URL}/images/edits (multipart, foto jadi acuan)
 *  - Tanpa foto -> POST {BASE_URL}/images/generations
 *
 * Env:
 *  - OPENAI_API_KEY      wajib
 *  - OPENAI_BASE_URL     base URL API (default https://api.openai.com/v1)
 *  - OPENAI_IMAGE_MODEL  model gambar (default gpt-image-1)
 *  - OPENAI_IMAGE_SIZE   ukuran output (default 1024x1024)
 *  - OPENAI_IMAGE_QUALITY standard|hd (hanya model yang mendukung)
 *  - OPENAI_TIMEOUT_MS   batas waktu request
 */

const API_KEY = process.env.OPENAI_API_KEY?.trim();
const BASE_URL = (process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\/+$/, "");
const DEFAULT_MODEL = process.env.OPENAI_IMAGE_MODEL?.trim() || "gpt-image-1";
const DEFAULT_SIZE = process.env.OPENAI_IMAGE_SIZE?.trim() || "1024x1024";
const DEFAULT_QUALITY = (process.env.OPENAI_IMAGE_QUALITY?.trim() as "standard" | "hd") || "standard";
const TIMEOUT_MS = parseInt(process.env.OPENAI_TIMEOUT_MS || "120000", 10);

function isValidApiKey(key: string | undefined): boolean {
  return !!key && key.startsWith("sk-") && key.length > 20;
}

function extFor(mime: string) {
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  return "jpg";
}

type ImagesResponse = { data?: Array<{ url?: string; b64_json?: string }> };

async function callImagesApi(params: {
  model: string;
  prompt: string;
  size: string;
  quality: string;
  n: number;
  image?: { bytes: Uint8Array; mime: string };
}): Promise<ImagesResponse> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const useEdit = Boolean(params.image);

  try {
    let response: Response;

    if (useEdit && params.image) {
      const form = new FormData();
      form.append("model", params.model);
      form.append("prompt", params.prompt);
      form.append("n", String(params.n));
      form.append("size", params.size);
      const blob = new Blob([new Uint8Array(params.image.bytes)], { type: params.image.mime });
      form.append("image[]", blob, `reference.${extFor(params.image.mime)}`);

      response = await fetch(`${BASE_URL}/images/edits`, {
        method: "POST",
        headers: { Authorization: `Bearer ${API_KEY}` },
        body: form,
        signal: controller.signal,
      });
    } else {
      const body: Record<string, unknown> = {
        model: params.model,
        prompt: params.prompt,
        n: params.n,
        size: params.size,
        response_format: "b64_json",
      };
      if (params.quality) body.quality = params.quality;

      response = await fetch(`${BASE_URL}/images/generations`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    }

    clearTimeout(timeoutId);

    if (!response.ok) {
      const errorText = await response.text();
      throw new GenerationError(
        mapHttpError(response.status),
        `Image API error (${response.status}): ${errorText}`,
        { retryable: response.status >= 500 || response.status === 429, detail: errorText }
      );
    }

    return (await response.json()) as ImagesResponse;
  } catch (error) {
    clearTimeout(timeoutId);
    if (error instanceof GenerationError) throw error;
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new GenerationError("timeout", "Request ke layanan gambar timeout", { retryable: true });
    }
    throw new GenerationError(
      "provider_unavailable",
      `Network error: ${error instanceof Error ? error.message : String(error)}`,
      { retryable: true }
    );
  }
}

async function downloadImage(url: string): Promise<Uint8Array> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 60000);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "Kamecos/1.0" },
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`Failed to download image: ${response.status}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    return new Uint8Array(arrayBuffer);
  } catch (error) {
    clearTimeout(timeoutId);
    throw new GenerationError("provider_unavailable", `Gagal download gambar: ${error instanceof Error ? error.message : String(error)}`, { retryable: true });
  }
}

function detectMimeType(bytes: Uint8Array): string | null {
  if (bytes.length < 4) return null;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) return "image/png";
  if (bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) return "image/jpeg";
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "image/webp";
  return null;
}

function mapHttpError(status: number): GenerationErrorCode {
  switch (status) {
    case 401: case 403: return "not_configured";
    case 400: return "invalid_input";
    case 429: return "provider_unavailable";
    case 500: case 502: case 503: case 504: return "provider_unavailable";
    default: return "internal";
  }
}

function estimateCostUsd(model: string, variants: number, size: string, quality: string): number {
  const prices: Record<string, number> = {
    "dall-e-3": quality === "hd" ? 0.08 : 0.04,
    "gpt-image-1": 0.05,
    "gpt-image-1-mini": 0.02,
    "gpt-image-2": 0.04,
    "dall-e-2": size === "1024x1024" ? 0.02 : size === "512x512" ? 0.018 : 0.016,
  };
  const price = prices[model] ?? 0.04;
  // provider_cost_usd bertipe numeric(10,4) dan satuannya USD.
  return Math.round(price * variants * 10000) / 10000;
}

export const openaiCompatibleProvider: ImageProvider = {
  id: "openai-compatible",
  label: "OpenAI Compatible (image generations/edits)",

  isConfigured(): boolean {
    return isValidApiKey(API_KEY);
  },

  async generate(request: GenerationRequest): Promise<GenerationResult> {
    const start = Date.now();

    if (!this.isConfigured()) {
      throw new GenerationError(
        "not_configured",
        "Layanan AI belum dikonfigurasi (OPENAI_API_KEY kosong atau tidak valid).",
        { retryable: false }
      );
    }

    const variants = Math.min(request.variants ?? 1, 4);
    const model = request.model || DEFAULT_MODEL;
    const size = DEFAULT_SIZE;
    const quality = DEFAULT_QUALITY;

    const images: GeneratedImage[] = [];
    const reference = request.inputImageBytes.length
      ? { bytes: request.inputImageBytes, mime: request.inputMimeType || "image/jpeg" }
      : undefined;

    for (let i = 0; i < variants; i++) {
      const seed = request.seed ?? Math.floor(Math.random() * 1_000_000_000);

      const response = await callImagesApi({
        model,
        prompt: request.prompt,
        size,
        quality,
        n: 1,
        image: reference,
      });

      if (!response.data || response.data.length === 0) {
        throw new GenerationError(
          "internal",
          "OpenAI API tidak mengembalikan gambar",
          { retryable: true, detail: JSON.stringify(response) }
        );
      }

      const imageUrl = response.data[0].url;
      if (!imageUrl) {
        const b64 = response.data[0].b64_json;
        if (!b64) {
          throw new GenerationError(
            "internal",
            "OpenAI API tidak mengembalikan URL maupun base64",
            { retryable: false, detail: JSON.stringify(response) }
          );
        }
        const bytes = Buffer.from(b64, "base64");
        images.push({
          bytes,
          mimeType: "image/png",
          seed: seed + i,
          meta: { openai: true, variant: i + 1, model },
        });
        continue;
      }

      const imageBytes = await downloadImage(imageUrl);
      const mimeType = detectMimeType(imageBytes) || "image/png";

      images.push({
        bytes: imageBytes,
        mimeType,
        seed: seed + i,
        meta: { openai: true, variant: i + 1, model, url: imageUrl },
      });
    }

    return {
      images,
      provider: "openai-compatible",
      model,
      providerCostUsd: estimateCostUsd(model, variants, size, quality),
      durationMs: Date.now() - start,
    };
  },
};

// Export default untuk registry
export default openaiCompatibleProvider;
