import {
  type ImageProvider,
  type GenerationRequest,
  type GenerationResult,
  type GeneratedImage,
} from "../types";

/**
 * Mock Provider — untuk development & testing tanpa API key.
 *
 * Menghasilkan placeholder SVG dengan watermark "MOCK" dan info job.
 * Diganti nanti dengan provider asli (Fal.ai, Replicate, custom API, dll).
 */
export const mockProvider: ImageProvider = {
  id: "mock",
  label: "Mock Provider (Development)",

  isConfigured(): boolean {
    return true; // selalu siap
  },

  async generate(request: GenerationRequest): Promise<GenerationResult> {
    const start = Date.now();

    // Simulasi delay (seolah-olah panggil API)
    await new Promise((r) => setTimeout(r, 500 + Math.random() * 1000));

    const variants = Math.min(Math.max(request.variants ?? 1, 1), 4);
    const baseSeed = request.seed ?? Math.floor(Math.random() * 1_000_000_000);
    const images: GeneratedImage[] = [];

    for (let i = 0; i < variants; i++) {
      const seed = baseSeed + i;
      images.push({
        bytes: createPlaceholderPng(seed, i + 1),
        // Bucket cosplay-outputs hanya menerima PNG/JPEG/WebP, jadi mock
        // menghasilkan PNG (bukan SVG) supaya upload tidak ditolak.
        mimeType: "image/png",
        seed,
        meta: {
          mock: true,
          variant: i + 1,
          width: PLACEHOLDER_SIZE,
          height: PLACEHOLDER_SIZE,
        },
      });
    }

    return {
      images,
      provider: this.id,
      model: "mock-v1",
      providerCostUsd: 0,
      durationMs: Date.now() - start,
    };
  },
};
/** Ukuran placeholder mock (piksel persegi). */
const PLACEHOLDER_SIZE = 512;

/**
 * Placeholder deterministik berformat PNG.
 *
 * ponytail: zlib "stored block" dipakai supaya tidak perlu zlib/kompresi di
 * semua runtime. Hasilnya ~790 KB per gambar; cukup untuk dev. Ganti dengan
 * deflateSync dari node:zlib kalau ukuran jadi masalah.
 */
function createPlaceholderPng(seed: number, variant: number): Uint8Array {
  const size = PLACEHOLDER_SIZE;
  const stride = size * 3 + 1; // 1 byte filter per baris
  const raw = new Uint8Array(stride * size);

  for (let y = 0; y < size; y++) {
    const row = y * stride;
    raw[row] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      const px = row + 1 + x * 3;
      // Gradien twilight gelap: #1e1e2e -> #2d2d44.
      const t = (x + y) / (2 * size);
      let r = 30 + Math.round(t * 15);
      let g = 30 + Math.round(t * 15);
      let b = 46 + Math.round(t * 22);

      // Garis tepi tipis supaya jelas ini placeholder, bukan foto.
      const border = x < 4 || y < 4 || x >= size - 4 || y >= size - 4;
      const innerBorder = (x === 40 || y === 40 || x === size - 41 || y === size - 41);

      // Pola blok 32px yang bergeser per varian/seed.
      const shift = (variant * 7 + (seed % 11)) * 8;
      const checker = ((Math.floor((x + shift) / 32) + Math.floor((y + shift) / 32)) % 2) === 0;

      if (border) {
        r = 74; g = 74; b = 106;
      } else if (innerBorder) {
        r = 58; g = 58; b = 90;
      } else if (checker && x > 40 && x < size - 41 && y > 40 && y < size - 41) {
        r = 42; g = 42; b = 64;
      }

      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
    }
  }

  return concatBytes([
    PNG_SIGNATURE,
    pngChunk("IHDR", ihdrData(size)),
    pngChunk("IDAT", zlibStored(raw)),
    pngChunk("IEND", new Uint8Array(0)),
  ]);
}

const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function ihdrData(size: number): Uint8Array {
  const out = new Uint8Array(13);
  const view = new DataView(out.buffer);
  view.setUint32(0, size); // width
  view.setUint32(4, size); // height
  out[8] = 8; // bit depth
  out[9] = 2; // color type: truecolor RGB
  out[10] = 0; // compression
  out[11] = 0; // filter
  out[12] = 0; // interlace
  return out;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const typeBytes = new Uint8Array([...type].map((c) => c.charCodeAt(0)));
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(typeBytes, 4);
  out.set(data, 8);
  const crcInput = concatBytes([typeBytes, data]);
  view.setUint32(8 + data.length, crc32(crcInput));
  return out;
}

/** zlib stream tanpa kompresi: header + stored blocks + adler32. */
function zlibStored(data: Uint8Array): Uint8Array {
  const blocks: Uint8Array[] = [new Uint8Array([0x78, 0x01])];
  const MAX = 65535;
  for (let offset = 0; offset < data.length; offset += MAX) {
    const chunk = data.subarray(offset, Math.min(offset + MAX, data.length));
    const final = offset + MAX >= data.length ? 1 : 0;
    const header = new Uint8Array(5);
    header[0] = final;
    header[1] = chunk.length & 0xff;
    header[2] = (chunk.length >> 8) & 0xff;
    header[3] = ~chunk.length & 0xff;
    header[4] = (~chunk.length >> 8) & 0xff;
    blocks.push(header, chunk);
  }
  const adler = new Uint8Array(4);
  new DataView(adler.buffer).setUint32(0, adler32(data));
  blocks.push(adler);
  return concatBytes(blocks);
}

function adler32(data: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < data.length; i++) {
    a = (a + data[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}
