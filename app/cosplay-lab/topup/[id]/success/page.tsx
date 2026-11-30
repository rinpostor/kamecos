import { redirect } from "next/navigation";

export default async function TopupSuccessRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/cosplay-lab/topup/${id}?paid=1`);
}
