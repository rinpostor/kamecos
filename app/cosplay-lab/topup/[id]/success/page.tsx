import { redirect } from "next/navigation";

// Halaman lama: status topup sekarang murni dari DB, bukan query string.
export default async function TopupSuccessRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/cosplay-lab/topup/${id}`);
}
