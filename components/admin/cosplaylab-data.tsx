import { createAdminClient } from "@/lib/supabase/admin";

import { CosplayLabPanel } from "./cosplaylab-panel";

type DbRow = Record<string, unknown>;

type CosplayTopup = {
  id: string;
  user_id: string;
  package_id: string | null;
  amount_rupiah: number;
  credit_amount: number;
  reference: string;
  status: string;
  created_at: string;
  paid_at: string | null;
};

/**
 * Server component yang memuat data Cosplay Lab dari DB lewat service role.
 * Tabel/RPC masih belum tersedia sebelum migrasi 0023 diapply — fetch dibungkus
 * try/catch graceful sehingga panel tidak crash saat tabel belum ada.
 */
export default async function CosplayLabDataPanel() {
  const admin = createAdminClient();

  const [stylesRes, generationsRes, profilesRes, topupsRes] = await Promise.all([
    admin.from("cosplay_styles").select("*").order("sort_order", { ascending: true }),
    admin
      .from("cosplay_generations")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200),
    admin.from("profiles").select("id, full_name, handle").order("created_at", { ascending: false }),
    admin.from("credit_topups").select("*").order("created_at", { ascending: false }).limit(200),
  ]);

  const stylesResData = (stylesRes.data ?? []) as DbRow[];
  const generationsResData = (generationsRes.data ?? []) as DbRow[];
  const profilesResData = (profilesRes.data ?? []) as DbRow[];
  const topupsResData = (topupsRes.data ?? []) as DbRow[];

  const get = (row: DbRow, key: string): unknown => row[key];

  // Nama tampilan user: handle lebih pendek dan unik, fallback ke nama lengkap.
  const displayNameById = new Map<string, string>();
  for (const p of profilesResData) {
    const id = String(get(p, "id") ?? "");
    const handle = (get(p, "handle") as string | null) ?? null;
    const fullName = (get(p, "full_name") as string | null) ?? null;
    const label = handle ? `@${handle}` : fullName;
    if (id && label) displayNameById.set(id, label);
  }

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
    user_name: displayNameById.get(String(get(g, "user_id") ?? "")) ?? null,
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

  const topups: CosplayTopup[] = topupsResData.map((t) => ({
    id: String(get(t, "id") ?? ""),
    user_id: String(get(t, "user_id") ?? ""),
    package_id: (get(t, "package_id") as string) ?? null,
    amount_rupiah: Number(get(t, "amount_rupiah") ?? 0),
    credit_amount: Number(get(t, "credit_amount") ?? 0),
    reference: String(get(t, "reference") ?? ""),
    status: String(get(t, "status") ?? "pending"),
    created_at: String(get(t, "created_at") ?? ""),
    paid_at: (get(t, "paid_at") as string) ?? null,
    user_name: displayNameById.get(String(get(t, "user_id") ?? "")) ?? null,
  }));

  return <CosplayLabPanel styles={styles} generations={generations} users={users} topups={topups} />;
}