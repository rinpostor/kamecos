import "server-only";

import { createClient } from "@supabase/supabase-js";

/**
 * Supabase admin client (service role). Dipakai untuk operasi server-side
 * yang butuh bypass RLS, mis. webhook/callback pembayaran dummy & sinkronisasi.
 * Jangan pernah expose ke client/browser.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error(
      "Supabase admin client membutuhkan NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY"
    );
  }

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
