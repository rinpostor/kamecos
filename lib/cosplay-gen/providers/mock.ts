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

    const variants = Math.min(request.variants ?? 1, 4);
    const images: GeneratedImage[] = [];

    for (let i = 0; i < variants; i++) {
      const seed = request.seed ?? Math.floor(Math.random() * 1_000_000_000);
      const svg = createPlaceholderSVG({
        jobId: request.jobId,
        variant: i + 1,
        total: variants,
        prompt: request.prompt.slice(0, 80),
        seed,
      });

      images.push({
        bytes: new TextEncoder().encode(svg),
        mimeType: "image/svg+xml",
        seed: seed + i,
        meta: {
          mock: true,
          variant: i + 1,
          width: 1024,
          height: 1024,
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

function createPlaceholderSVG(params: {
  jobId: string;
  variant: number;
  total: number;
  prompt: string;
  seed: number;
}): string {
  const { jobId, variant, total, prompt, seed } = params;
  const shortId = jobId.slice(0, 8);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#1e1e2e"/>
      <stop offset="100%" style="stop-color:#2d2d44"/>
    </linearGradient>
    <filter id="glow">
      <feGaussianBlur stdDeviation="4" result="coloredBlur"/>
      <feMerge>
        <feMergeNode in="coloredBlur"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>
  </defs>
  <rect width="1024" height="1024" fill="url(#bg)"/>
  <rect x="50" y="50" width="924" height="924" fill="none" stroke="#4a4a6a" stroke-width="2" rx="16"/>
  
  <text x="512" y="180" font-family="system-ui, sans-serif" font-size="28" font-weight="bold" fill="#ffffff" text-anchor="middle" filter="url(#glow)">
    MOCK PROVIDER
  </text>
  
  <text x="512" y="230" font-family="system-ui, sans-serif" font-size="16" fill="#a0a0c0" text-anchor="middle">
    Job: ${shortId} • Variant ${variant}/${total}
  </text>
  
  <text x="512" y="270" font-family="system-ui, sans-serif" font-size="14" fill="#8080a0" text-anchor="middle">
    Seed: ${seed}
  </text>
  
  <rect x="150" y="320" width="724" height="300" rx="12" fill="#1a1a2e" stroke="#3a3a5a" stroke-width="1"/>
  <text x="512" y="400" font-family="system-ui, sans-serif" font-size="14" fill="#8080a0" text-anchor="middle">
    [Generated Image Area]
  </text>
  <text x="512" y="430" font-family="system-ui, sans-serif" font-size="12" fill="#606080" text-anchor="middle">
    Prompt: ${prompt}...
  </text>
  
  <text x="512" y="680" font-family="system-ui, sans-serif" font-size="12" fill="#505070" text-anchor="middle">
    ⚠️ MOCK OUTPUT — Replace with real AI provider
  </text>
  <text x="512" y="710" font-family="system-ui, sans-serif" font-size="11" fill="#404060" text-anchor="middle">
    Job ID: ${jobId} | Provider: mock-v1
  </text>
  
  <g transform="translate(512, 820)">
    <circle r="8" fill="#3a3a5a" opacity="0.5">
      <animate attributeName="opacity" values="0.2;1;0.2" dur="1.5s" repeatCount="indefinite" begin="0s"/>
    </circle>
    <circle r="8" fill="#3a3a5a" opacity="0.5" cx="-30">
      <animate attributeName="opacity" values="0.2;1;0.2" dur="1.5s" repeatCount="indefinite" begin="0.5s"/>
    </circle>
    <circle r="8" fill="#3a3a5a" opacity="0.5" cx="30">
      <animate attributeName="opacity" values="0.2;1;0.2" dur="1.5s" repeatCount="indefinite" begin="1s"/>
    </circle>
  </g>
</svg>`;
}