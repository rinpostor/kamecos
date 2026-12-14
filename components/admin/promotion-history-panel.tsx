import { connection } from "next/server";

import { PromotionHistoryTab } from "@/components/transaksi/promotion-history";
import { fetchPromotionTransactions } from "@/lib/promotion-history";

export default async function PromotionHistoryPanel() {
  await connection();
  const rows = await fetchPromotionTransactions("", "admin", null);
  return <PromotionHistoryTab rows={rows} isAdmin />;
}
