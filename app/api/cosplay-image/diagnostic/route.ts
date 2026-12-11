import { NextResponse } from "next/server";

import { requireAdmin } from "@/lib/auth/guards";
import { listRegisteredProviders } from "@/lib/cosplay-gen/registry";

/**
 * Diagnosa konfigurasi provider generate untuk admin. Tidak pernah
 * mengembalikan nilai rahasia — hanya ada/tidaknya dan bentuknya.
 */
export async function GET() {
  await requireAdmin();

  const providerEnv = process.env.COSPLAY_PROVIDER?.trim() ?? "";
  const apiKey = process.env.OPENAI_API_KEY ?? "";
  const providers = listRegisteredProviders();
  const active = providers.find((p) => p.id === providerEnv);

  const problems: string[] = [];
  if (!providerEnv) problems.push("COSPLAY_PROVIDER belum diisi.");
  else if (!active) problems.push(`COSPLAY_PROVIDER="${providerEnv}" tidak dikenal.`);
  if (!apiKey) problems.push("OPENAI_API_KEY belum diisi.");
  else if (!apiKey.startsWith("sk-") || apiKey.length <= 20) {
    problems.push("OPENAI_API_KEY bentuknya tidak valid (harus diawali 'sk-' dan lebih dari 20 karakter).");
  }
  if (active && !active.configured) problems.push(`Provider "${active.id}" melaporkan belum terkonfigurasi.`);

  return NextResponse.json(
    {
      ok: problems.length === 0,
      nodeEnv: process.env.NODE_ENV ?? null,
      provider: providerEnv || null,
      providers,
      apiKeyPresent: apiKey.length > 0,
      apiKeyLength: apiKey.length,
      baseUrl: process.env.OPENAI_BASE_URL ?? null,
      model: process.env.OPENAI_IMAGE_MODEL ?? null,
      problems,
    },
    { status: problems.length === 0 ? 200 : 503 },
  );
}
