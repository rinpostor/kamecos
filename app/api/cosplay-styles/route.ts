import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  try {
    const admin = createAdminClient();

    const { data, error } = await admin
      .from("cosplay_styles")
      .select("id, slug, name, description, credit_cost, preview_image_path, sort_order, prompt_template, negative_prompt, is_active")
      .eq("is_active", true)
      .order("sort_order", { ascending: true });

    if (error) throw error;

    // Map snake_case DB fields to camelCase TypeScript types
    const styles = (data ?? []).map((style) => ({
      id: style.id,
      slug: style.slug,
      name: style.name,
      description: style.description,
      promptTemplate: style.prompt_template ?? "",
      negativePrompt: style.negative_prompt ?? null,
      previewImagePath: style.preview_image_path ?? null,
      creditCost: style.credit_cost ?? 3000,
      isActive: style.is_active ?? true,
      sortOrder: style.sort_order ?? 0,
    }));

    return Response.json(styles);
  } catch (error) {
    console.error("Failed to fetch cosplay styles:", error);
    return Response.json({ error: "Failed to fetch styles" }, { status: 500 });
  }
}