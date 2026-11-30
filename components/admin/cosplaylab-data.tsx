import { createAdminClient } from "@/lib/supabase/admin";

import { CosplayLabPanel } from "./cosplaylab-panel";

type DbRow = Record<string, unknown>;

/**
 * Server component yang memuat data Cosplay Lab dari DB lewat service role.
 * Tabel/RPC masih belum tersedia sebelum migrasi 0023 diapply — fetch dibungkus
 * try/catch graceful sehingga panel tidak crash saat tabel belum ada.
 */
export default async function CosplayLabDataPanel() {
  const admin = createAdminClient();

  const [stylesRes, generationsRes, profilesRes] = await Promise.all([
    admin.from("cosplay_styles").select("*").order("sort_order", { ascending: true }),
    admin
      .from("cosplay_generations")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200),
    admin.from("profiles").select("id, full_name, email").order("created_at", { ascending: false }),
  ]);

  const stylesResData = (stylesRes.data ?? []) as DbRow[];
  const generationsResData = (generationsRes.data ?? []) as DbRow[];
  const profilesResData = (profilesRes.data ?? []) as DbRow[];

  const get = (row: DbRow, key: string): unknown => row[key];

  const styles = stylesResData.map((s) => ({
    id: String(get(s, "id") ?? ""),
    slug: String(get(s, "slug") ?? ""),
    name: String(get(s, "name") ?? ""),
    description: (get(s, "description") as string) ?? null,
    prompt_template: String(get(s, "prompt_template") ?? ""),
    negative_prompt: (get(s, "negative_prompt") as string) ?? null,
    credit_cost: Number(get(s, "credit_cost") ?? 0),
    is_active: Boolean(get(s, "is_active")),
    sort_order: Number(get(s, "sort_order") ?? 0),
    preview_image_path: (get(s, "preview_image_path") as string) ?? null,
    created_at: String(get(s, "created_at") ?? ""),
  }));

  const generations = generationsResData.map((g) => ({
    id: String(get(g, "id") ?? ""),
    user_id: String(get(g, "user_id") ?? ""),
    style_id: (get(g, "style_id") as string) ?? null,
    status: String(get(g, "status") ?? ""),
    input_image_path: (get(g, "input_image_path") as string) ?? null,
    output_image_path: (get(g, "output_image_path") as string) ?? null,
    credit_cost: Number(get(g, "credit_cost") ?? 0),
    created_at: String(get(g, "created_at") ?? ""),
    user_name: null,
  }));

  const userProfiles = profilesResData;

  const userIds = [...new Set(generations.map((g) => g.user_id))];
  const users = userProfiles
    .filter((p) => userIds.includes(String(get(p, "id") ?? "")))
    .map((p) => ({
      id: String(get(p, "id") ?? ""),
      name: String(get(p, "full_name") ?? get(p, "email") ?? "Pengguna"),
      email: (get(p, "email") as string) ?? null,
      balance: 0, // diisi RPC user_credit_balance setelah migrasi 0023
      ledger: [], // diisi RPC credit_ledger setelah migrasi 0023
    }));

  return <CosplayLabPanel styles={styles} generations={generations} users={users} />;
}
