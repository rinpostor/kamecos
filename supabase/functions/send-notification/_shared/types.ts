export type NotificationEvent =
  | "booking_created"
  | "booking_confirmed"
  | "booking_rejected"
  | "payment_received"
  | "session_started"
  | "gallery_ready"
  | "review_received"
  | "payout_processed";

export interface NotificationPayload {
  event: NotificationEvent;
  bookingId: string;
  // Common fields
  cosplayerEmail?: string;
  cosplayerName?: string;
  kamekoEmail?: string;
  kamekoName?: string;
  // Event-specific fields
  packageName?: string;
  slotDate?: string;
  startTime?: string;
  endTime?: string;
  totalAmount?: number;
  paymentRef?: string;
  progressNote?: string;
  galleryUrl?: string;
  reviewRating?: number;
  reviewComment?: string;
  reviewReply?: string;
  payoutAmount?: number;
  payoutRef?: string;
}

export interface EmailTemplateData {
  subject: string;
  html: string;
  text: string;
}

export interface SendEmailParams {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export interface EdgeFunctionResponse {
  success: boolean;
  message?: string;
  errors?: string[];
}