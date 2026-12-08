import "server-only";
import { createHash } from "crypto";

/**
 * Midtrans Snap integration (server-side).
 * - Create Snap transaction token via Snap API
 * - Verify notification signature_key
 * - Parse webhook/notification payload
 *
 * Requires env:
 *   MIDTRANS_SERVER_KEY
 *   MIDTRANS_CLIENT_KEY (for client Snap JS, exposed via NEXT_PUBLIC_*)
 *   MIDTRANS_IS_PRODUCTION=true|false (optional, default false/sandbox)
 */

export type MidtransGateway = "midtrans";

/** Batas waktu panggilan HTTP ke Midtrans (ms). Tanpa ini request bisa menggantung. */
const GATEWAY_TIMEOUT_MS = 15_000;

export type MidtransConfig = {
  serverKey: string;
  clientKey: string;
  isProduction: boolean;
};

export type MidtransCustomer = {
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
};

export type MidtransItemDetail = {
  id: string;
  price: number;
  quantity: number;
  name: string;
};

export type CreateSnapTransactionInput = {
  orderId: string;
  grossAmount: number;
  customer?: MidtransCustomer;
  itemDetails?: MidtransItemDetail[];
  enabledPayments?: string[];
  finishRedirectUrl?: string;
  /** optional expiry in minutes */
  expiryMinutes?: number;
};

export type CreateSnapTransactionResult = {
  token: string;
  redirect_url: string;
  order_id: string;
};

export type MidtransNotification = {
  transaction_time?: string;
  transaction_status?: string;
  transaction_id?: string;
  status_message?: string;
  status_code?: string;
  signature_key?: string;
  settlement_time?: string;
  payment_type?: string;
  order_id?: string;
  merchant_id?: string;
  gross_amount?: string;
  fraud_status?: string;
  currency?: string;
  [key: string]: unknown;
};

export function getMidtransConfig(): MidtransConfig | null {
  const serverKey = process.env.MIDTRANS_SERVER_KEY?.trim();
  const clientKey = (process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY || process.env.MIDTRANS_CLIENT_KEY || "").trim();
  if (!serverKey || !clientKey) return null;
  const isProduction = String(process.env.MIDTRANS_IS_PRODUCTION || "").toLowerCase() === "true";
  return { serverKey, clientKey, isProduction };
}

export function isMidtransConfigured(): boolean {
  return getMidtransConfig() !== null;
}

export function getMidtransSnapApiBase(isProduction: boolean) {
  return isProduction ? "https://app.midtrans.com/snap/v1" : "https://app.sandbox.midtrans.com/snap/v1";
}

export function getMidtransSnapJsUrl(isProduction: boolean) {
  return isProduction ? "https://app.midtrans.com/snap/snap.js" : "https://app.sandbox.midtrans.com/snap/snap.js";
}

function basicAuthHeader(serverKey: string) {
  // Midtrans uses server key as Basic auth username with empty password
  return `Basic ${Buffer.from(`${serverKey}:`).toString("base64")}`;
}

export async function createSnapTransaction(
  cfg: MidtransConfig,
  input: CreateSnapTransactionInput
): Promise<CreateSnapTransactionResult> {
  const base = getMidtransSnapApiBase(cfg.isProduction);
  const gross = Math.max(0, Math.round(input.grossAmount));
  const payload: Record<string, unknown> = {
    transaction_details: {
      order_id: input.orderId,
      gross_amount: gross,
    },
    credit_card: { secure: true },
  };

  if (input.customer && (input.customer.email || input.customer.first_name || input.customer.phone)) {
    payload.customer_details = input.customer;
  }

  if (input.itemDetails && input.itemDetails.length > 0) {
    payload.item_details = input.itemDetails.map((it) => ({
      id: it.id,
      price: Math.max(0, Math.round(it.price)),
      quantity: Math.max(1, Math.round(it.quantity)),
      name: String(it.name || "Item").slice(0, 50),
    }));
  } else {
    payload.item_details = [
      {
        id: input.orderId,
        price: gross,
        quantity: 1,
        name: "Pembayaran Booking Kamecos",
      },
    ];
  }

  if (input.enabledPayments && input.enabledPayments.length > 0) {
    payload.enabled_payments = input.enabledPayments;
  }

  if (input.finishRedirectUrl) {
    payload.callbacks = { finish: input.finishRedirectUrl };
  }

  if (input.expiryMinutes && input.expiryMinutes > 0) {
    payload.expiry = {
      unit: "minutes",
      duration: Math.round(input.expiryMinutes),
    };
  }

  const res = await fetch(`${base}/transactions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: basicAuthHeader(cfg.serverKey),
    },
    body: JSON.stringify(payload),
    cache: "no-store",
    signal: AbortSignal.timeout(GATEWAY_TIMEOUT_MS),
  });

  const text = await res.text();
  let json: MidtransCreateResponse | null = null;
  try {
    json = text ? (JSON.parse(text) as MidtransCreateResponse) : null;
  } catch {
    json = null;
  }

  if (!res.ok) {
    const msg =
      (json &&
        ((Array.isArray(json.error_messages) && json.error_messages.join(", ")) ||
          json.message ||
          json.status_message)) ||
      `Midtrans error ${res.status}`;
    throw new Error(String(msg));
  }

  if (!json?.token || !json?.redirect_url) {
    throw new Error("Respons Midtrans tidak berisi token/redirect_url");
  }

  return {
    token: String(json.token),
    redirect_url: String(json.redirect_url),
    order_id: String(json.order_id || input.orderId),
  };
}

/**
 * Verifikasi signature_key notifikasi Midtrans.
 * signature_key = SHA512(order_id + status_code + gross_amount + serverKey)
 */
/** ResponsMidtrans saat membuat transaksi (subset field yang dipakai aplikasi). */
type MidtransCreateResponse = {
  token?: string;
  redirect_url?: string;
  order_id?: string;
  error_messages?: string[];
  message?: string;
  status_message?: string;
};

export function verifyMidtransSignature(n: MidtransNotification, serverKey: string): boolean {
  const orderId = String(n.order_id || "");
  const statusCode = String(n.status_code || "");
  const grossAmount = String(n.gross_amount || "");
  const signatureKey = String(n.signature_key || "");
  if (!orderId || !statusCode || !grossAmount || !signatureKey) return false;

  const raw = `${orderId}${statusCode}${grossAmount}${serverKey}`;
  const expected = createHash("sha512").update(raw).digest("hex");
  // constant-time compare (best effort)
  if (expected.length !== signatureKey.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ signatureKey.charCodeAt(i);
  }
  return diff === 0;
}

export type NormalizedMidtransStatus = {
  /** status payment di tabel payments */
  paymentStatus: "menunggu" | "dibayar" | "dikembalikan";
  /** apakah ini event sukses pembayaran (settlement/capture accept) */
  isPaidSuccess: boolean;
  /** apakah terminal gagal/expired/cancel/deny */
  isFailedTerminal: boolean;
  /** apakah refund/chargeback */
  isRefund: boolean;
  /** raw status */
  transactionStatus: string;
  fraudStatus: string;
};

export function normalizeMidtransStatus(n: MidtransNotification): NormalizedMidtransStatus {
  const ts = String(n.transaction_status || "").toLowerCase();
  const fs = String(n.fraud_status || "").toLowerCase();

  // Sukses: settlement, atau capture dengan fraud_status accept
  if (ts === "settlement" || (ts === "capture" && (fs === "accept" || fs === ""))) {
    return { paymentStatus: "dibayar", isPaidSuccess: true, isFailedTerminal: false, isRefund: false, transactionStatus: ts, fraudStatus: fs };
  }
  // Pending/challenge -> masih menunggu
  if (ts === "pending" || (ts === "capture" && fs === "challenge")) {
    return { paymentStatus: "menunggu", isPaidSuccess: false, isFailedTerminal: false, isRefund: false, transactionStatus: ts, fraudStatus: fs };
  }
  // Refund / chargeback / partial_refund
  if (ts === "refund" || ts === "chargeback" || ts === "partial_refund") {
    return { paymentStatus: "dikembalikan", isPaidSuccess: false, isFailedTerminal: true, isRefund: true, transactionStatus: ts, fraudStatus: fs };
  }
  // Gagal terminal: deny, cancel, expire, failure
  if (ts === "deny" || ts === "cancel" || ts === "expire" || ts === "failure") {
    // kalau sebelumnya sudah dibayar, ini bisa jadi refund flow di beberapa kasus, tapi default treat as terminal gagal
    return { paymentStatus: "menunggu", isPaidSuccess: false, isFailedTerminal: true, isRefund: false, transactionStatus: ts, fraudStatus: fs };
  }
  // default aman: treat as pending
  return { paymentStatus: "menunggu", isPaidSuccess: false, isFailedTerminal: false, isRefund: false, transactionStatus: ts, fraudStatus: fs };
}

/**
 * Ambil status transaksi dari Midtrans Status API (opsional, untuk sinkronisasi aktif).
 */
export async function fetchMidtransTransactionStatus(
  cfg: MidtransConfig,
  orderIdOrTransactionId: string
): Promise<MidtransNotification | null> {
  const base = cfg.isProduction ? "https://api.midtrans.com/v2" : "https://api.sandbox.midtrans.com/v2";
  const res = await fetch(`${base}/${encodeURIComponent(orderIdOrTransactionId)}/status`, {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: basicAuthHeader(cfg.serverKey),
    },
    cache: "no-store",
    signal: AbortSignal.timeout(GATEWAY_TIMEOUT_MS),
  });
  const text = await res.text();
  let json: MidtransNotification | null = null;
  try {
    json = text ? (JSON.parse(text) as MidtransNotification) : null;
  } catch {
    json = null;
  }
  if (!res.ok || !json) return null;
  return json;
}
