// Environment variables for Edge Functions
// These are set in Supabase Dashboard → Edge Functions → Secrets

export const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
export const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
export const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
export const APP_URL = Deno.env.get("APP_URL") ?? "https://kamecos.id";
export const FROM_EMAIL = Deno.env.get("FROM_EMAIL") ?? "notifications@kamecos.id";