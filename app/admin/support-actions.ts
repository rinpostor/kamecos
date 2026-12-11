"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAdmin } from "@/lib/auth/guards";
import { sendAdminMessage, setSupportThreadStatus } from "@/lib/support/chat";

function backToThread(threadId: string, tone: "success" | "error", message: string) {
  return `/admin?tab=bantuan&thread=${encodeURIComponent(threadId)}&tone=${tone}&message=${encodeURIComponent(message)}`;
}

/** Kirim balasan admin ke thread bantuan pengguna. */
export async function replySupportThread(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const threadId = String(formData.get("threadId") ?? "");
  if (!threadId) redirect("/admin?tab=bantuan&tone=error&message=Thread%20tidak%20valid.");

  let error: string | null = null;
  try {
    await sendAdminMessage(admin.id, threadId, formData.get("body"));
  } catch (cause) {
    error = cause instanceof Error ? cause.message : "Balasan gagal dikirim.";
  }

  revalidatePath("/admin");
  if (error) redirect(backToThread(threadId, "error", error));
  redirect(backToThread(threadId, "success", "Balasan terkirim."));
}

/** Tandai thread selesai atau buka kembali. */
export async function updateSupportThreadStatus(formData: FormData): Promise<void> {
  await requireAdmin();
  const threadId = String(formData.get("threadId") ?? "");
  const status = formData.get("status") === "closed" ? "closed" : "open";
  if (!threadId) redirect("/admin?tab=bantuan&tone=error&message=Thread%20tidak%20valid.");

  let error: string | null = null;
  try {
    await setSupportThreadStatus(threadId, status);
  } catch (cause) {
    error = cause instanceof Error ? cause.message : "Status gagal diubah.";
  }

  revalidatePath("/admin");
  if (error) redirect(backToThread(threadId, "error", error));
  redirect(
    backToThread(
      threadId,
      "success",
      status === "closed" ? "Thread ditandai selesai." : "Thread dibuka kembali.",
    ),
  );
}
