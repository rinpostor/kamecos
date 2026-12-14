export interface CosplayerPaymentRow {
  id: string;
  booking_id: string;
  payment_type: "full" | "refund";
  amount: number;
  status: "menunggu" | "dibayar" | "dikembalikan";
  gateway: string | null;
  gateway_ref: string | null;
  created_at: string;
  booking: {
    id: string;
    kameko_name: string;
    kameko_handle: string | null;
    package_name: string;
    slot_date: string;
    start_time: string | null;
    end_time: string | null;
    total_amount: number;
    service_fee: number;
    status: string;
  } | null;
}

export interface AdminPaymentRow {
  id: string;
  booking_id: string;
  payment_type: "full" | "refund";
  amount: number;
  status: "menunggu" | "dibayar" | "dikembalikan";
  gateway: string | null;
  gateway_ref: string | null;
  created_at: string;
  booking: {
    id: string;
    cosplayer_id: string;
    kameko_id: string;
    package_id: string;
    slot_date: string;
    start_time: string | null;
    end_time: string | null;
    total_amount: number;
    service_fee: number;
    status: string;
    cosplayer_name: string;
    cosplayer_handle: string | null;
    kameko_name: string;
    kameko_handle: string | null;
    package_name: string;
  } | null;
}

export interface KamekoWalletRow {
  id: string;
  booking_id: string | null;
  amount: number;
  txn_type: "kredit" | "debit";
  status: string;
  description: string | null;
  created_at: string;
  booking: {
    id: string;
    slot_date: string;
    cosplayer_id: string;
    kameko_id: string;
    total_amount: number;
    cosplayer_name: string;
    cosplayer_handle: string | null;
  } | null;
}


export interface AdminWalletRow {
  id: string;
  kameko_id: string;
  booking_id: string | null;
  amount: number;
  txn_type: "kredit" | "debit";
  status: string;
  description: string | null;
  created_at: string;
  kameko_name: string;
  kameko_handle: string | null;
  booking: {
    id: string;
    slot_date: string;
    cosplayer_id: string;
    total_amount: number;
    cosplayer_name: string;
    cosplayer_handle: string | null;
  } | null;
}

export interface PromotionTransactionRow {
  id: string;
  kind: "kameko" | "cosplayer";
  ownerName: string;
  ownerHandle: string | null;
  planName: string;
  durationDays: number;
  priceCents: number;
  status: "pending" | "paid" | "failed" | "refunded" | "rejected";
  paymentMethod: string | null;
  paymentRef: string | null;
  rejectionReason: string | null;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
}
