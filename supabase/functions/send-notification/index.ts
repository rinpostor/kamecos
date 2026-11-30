import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

import { RESEND_API_KEY, APP_URL } from "./_shared/env.ts";
import { sendEmail } from "./_shared/resend.ts";
import type { NotificationPayload, NotificationEvent } from "./_shared/types.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function getTemplate(event: NotificationEvent): string {
  const templateMap: Record<NotificationEvent, string> = {
    booking_created: "booking_created.html",
    booking_confirmed: "booking_confirmed.html",
    booking_rejected: "booking_rejected.html",
    payment_received: "payment_received.html",
    session_started: "session_started.html",
    gallery_ready: "gallery_ready.html",
    review_received: "review_received.html",
    payout_processed: "payout_processed.html",
  };
  return templateMap[event];
}

async function loadTemplate(event: NotificationEvent): Promise<string> {
  const templateName = getTemplate(event);
  try {
    const response = await fetch(new URL(`./templates/${templateName}`, import.meta.url));
    if (!response.ok) throw new Error(`Template ${templateName} not found`);
    return await response.text();
  } catch {
    // Fallback minimal template
    return `
      <div class="greeting">Halo {{#if cosplayerName}}{{cosplayerName}}{{else}}{{kamekoName}}{{/if}},</div>
      <p class="message">Notifikasi untuk event: ${event}</p>
      <div class="details">
        <div class="detail-row"><span class="detail-label">Booking ID</span><span class="detail-value">{{bookingId}}</span></div>
      </div>
      <div style="text-align: center;"><a href="${APP_URL}/booking/{{bookingId}}" class="button">Lihat Detail</a></div>
    `;
  }
}

function renderTemplate(template: string, data: Record<string, unknown>): string {
  let rendered = template;

  // Handle conditionals {{#if key}}...{{/if}}
  rendered = rendered.replace(/\{\{#if\s+(\w+)\}\}([\s\S]*?)\{\{\/if\}\}/g, (match, key, content) => {
    const value = data[key];
    return value ? content : "";
  });

  // Handle opposite conditionals {{#unless key}}...{{/unless}}
  rendered = rendered.replace(/\{\{#unless\s+(\w+)\}\}([\s\S]*?)\{\{\/unless\}\}/g, (match, key, content) => {
    const value = data[key];
    return !value ? content : "";
  });

  // Handle loops {{#repeat count}}...{{/repeat}} - simple star rating
  rendered = rendered.replace(/\{\{#repeat\s+(\w+)\}\}([\s\S]*?)\{\{\/repeat\}\}/g, (match, key, content) => {
    const count = Number(data[key]) || 0;
    return content.repeat(Math.max(0, Math.min(count, 10)));
  });

  // Handle simple variable substitution {{key}}
  rendered = rendered.replace(/\{\{(\w+)\}\}/g, (match, key) => {
    const value = data[key];
    return value !== undefined && value !== null ? String(value) : "";
  });

  // Handle arithmetic in template {{#if startTime}} etc
  rendered = rendered.replace(/\{\{#if\s+(\w+)\}\}/g, (match, key) => {
    const value = data[key];
    return value ? "" : "<!-- conditional removed -->";
  });

  return rendered;
}

function getBaseTemplate(): string {
  // We'll embed the base template directly to avoid extra fetch
  return `
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{{subject}}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #1f2937; background-color: #f3f4f6; }
    .email-wrapper { max-width: 600px; margin: 0 auto; padding: 24px 16px; }
    .card { background: #ffffff; border-radius: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); overflow: hidden; }
    .header { background: linear-gradient(135deg, #1f2937 0%, #374151 100%); padding: 32px 24px; text-align: center; }
    .logo { width: 48px; height: 48px; background: #ffffff; border-radius: 12px; display: inline-flex; align-items: center; justify-content: center; margin-bottom: 16px; }
    .logo svg { width: 28px; height: 28px; color: #1f2937; }
    .header h1 { color: #ffffff; font-size: 24px; font-weight: 700; }
    .header p { color: #d1d5db; font-size: 14px; margin-top: 8px; }
    .content { padding: 32px 24px; }
    .greeting { font-size: 16px; margin-bottom: 16px; }
    .greeting strong { color: #1f2937; }
    .message { font-size: 15px; color: #374151; margin-bottom: 24px; line-height: 1.7; }
    .details { background: #f9fafb; border-radius: 8px; padding: 20px; margin: 24px 0; }
    .detail-row { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid #e5e7eb; }
    .detail-row:last-child { border-bottom: none; }
    .detail-label { color: #6b7280; font-size: 14px; }
    .detail-value { color: #1f2937; font-weight: 500; font-size: 14px; text-align: right; max-width: 65%; word-break: break-word; }
    .button { display: inline-block; background: #1f2937; color: #ffffff !important; padding: 14px 28px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 15px; margin: 16px 0; transition: background 0.2s; }
    .button:hover { background: #374151; }
    .button-secondary { background: #6b7280; }
    .button-secondary:hover { background: #4b5563; }
    .footer { background: #f9fafb; padding: 24px; text-align: center; border-top: 1px solid #e5e7eb; }
    .footer p { color: #9ca3af; font-size: 12px; margin: 4px 0; }
    .footer a { color: #6b7280; text-decoration: none; }
    .footer a:hover { text-decoration: underline; }
    .badge { display: inline-block; padding: 4px 12px; border-radius: 9999px; font-size: 12px; font-weight: 600; }
    .badge-success { background: #dcfce7; color: #166534; }
    .badge-warning { background: #fef3c7; color: #92400e; }
    .badge-info { background: #dbeafe; color: #1e40af; }
    .badge-danger { background: #fee2e2; color: #991b1b; }
    .divider { height: 1px; background: #e5e7eb; margin: 24px 0; }
    @media (max-width: 480px) {
      .email-wrapper { padding: 16px 8px; }
      .content { padding: 24px 16px; }
      .detail-row { flex-direction: column; gap: 4px; }
      .detail-value { text-align: left; max-width: 100%; }
    }
  </style>
</head>
<body>
  <div class="email-wrapper">
    <div class="card">
      <div class="header">
        <div class="logo">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" d="M3.75 3v11.25A2.25 2.25 0 0 0 6 16.5h1.5M18 15V4.5a2.25 2.25 0 0 0-2.25-2.25H6.75M9 14.25h4.5m-7.5 0l3 3m0 0l3-3m-3 3v-6.75" />
          </svg>
        </div>
        <h1>Kamecos</h1>
        <p>Marketplace Fotografer Cosplay</p>
      </div>
      <div class="content">
        {{content}}
      </div>
      <div class="footer">
        <p><strong>Kamecos</strong> — Menghubungkan Cosplayer & Fotografer</p>
        <p>${APP_URL}</p>
        <p>Jika Anda tidak mengharapkan email ini, abaikan saja.</p>
      </div>
    </div>
  </div>
</body>
</html>
  `.trim();
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function getSubject(event: NotificationEvent, data: NotificationPayload): string {
  const subjects: Record<NotificationEvent, string> = {
    booking_created: `Booking Baru #${data.bookingId.slice(0, 8)} - ${data.packageName ?? "Paket"}`,
    booking_confirmed: `Booking Dikonfirmasi #${data.bookingId.slice(0, 8)}`,
    booking_rejected: `Booking Ditolak #${data.bookingId.slice(0, 8)}`,
    payment_received: `Pembayaran Diterima #${data.bookingId.slice(0, 8)}`,
    session_started: `Sesi Dimulai #${data.bookingId.slice(0, 8)}`,
    gallery_ready: `Galeri Siap Diunduh #${data.bookingId.slice(0, 8)}`,
    review_received: `Ulasan Baru dari ${data.cosplayerName ?? "Cosplayer"}`,
    payout_processed: `Pencairan Dana Rp${data.payoutAmount ? formatCurrency(data.payoutAmount) : "0"} #${data.bookingId.slice(0, 8)}`,
  };
  return subjects[event];
}

async function sendNotificationEmail(
  to: string,
  event: NotificationEvent,
  data: NotificationPayload,
  isCosplayer: boolean
): Promise<{ success: boolean; error?: string }> {
  const subject = getSubject(event, data);
  const template = await loadTemplate(event);
  const baseTemplate = getBaseTemplate();

  const templateData = {
    ...data,
    totalAmount: data.totalAmount ? formatCurrency(data.totalAmount) : "0",
    payoutAmount: data.payoutAmount ? formatCurrency(data.payoutAmount) : "0",
    appUrl: APP_URL,
    isCosplayer: isCosplayer ? "true" : "",
    isKameko: !isCosplayer ? "true" : "",
  };

  const content = renderTemplate(template, templateData);
  const html = baseTemplate.replace("{{content}}", content).replace("{{subject}}", subject).replace("{{appUrl}}", APP_URL);

  const text = content
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();

  return sendEmail({ to, subject, html, text });
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  if (!RESEND_API_KEY) {
    return new Response(
      JSON.stringify({ success: false, error: "RESEND_API_KEY not configured" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  let payload: NotificationPayload;
  try {
    payload = await req.json();
  } catch {
    return new Response(
      JSON.stringify({ success: false, error: "Invalid JSON payload" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const { event, bookingId, cosplayerEmail, cosplayerName, kamekoEmail, kamekoName } = payload;

  if (!event || !bookingId) {
    return new Response(
      JSON.stringify({ success: false, error: "Missing required fields: event, bookingId" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const validEvents: NotificationEvent[] = [
    "booking_created",
    "booking_confirmed",
    "booking_rejected",
    "payment_received",
    "session_started",
    "gallery_ready",
    "review_received",
    "payout_processed",
  ];

  if (!validEvents.includes(event)) {
    return new Response(
      JSON.stringify({ success: false, error: `Invalid event: ${event}` }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const results: Array<{ to: string; success: boolean; error?: string }> = [];

  // Determine recipients based on event type
  const recipients: Array<{ email: string; name: string; isCosplayer: boolean }> = [];

  switch (event) {
    case "booking_created":
      if (cosplayerEmail) recipients.push({ email: cosplayerEmail, name: cosplayerName ?? "Cosplayer", isCosplayer: true });
      if (kamekoEmail) recipients.push({ email: kamekoEmail, name: kamekoName ?? "Kameko", isCosplayer: false });
      break;
    case "booking_confirmed":
    case "booking_rejected":
      if (cosplayerEmail) recipients.push({ email: cosplayerEmail, name: cosplayerName ?? "Cosplayer", isCosplayer: true });
      break;
    case "payment_received":
    case "session_started":
      if (cosplayerEmail) recipients.push({ email: cosplayerEmail, name: cosplayerName ?? "Cosplayer", isCosplayer: true });
      if (kamekoEmail) recipients.push({ email: kamekoEmail, name: kamekoName ?? "Kameko", isCosplayer: false });
      break;
    case "gallery_ready":
      if (cosplayerEmail) recipients.push({ email: cosplayerEmail, name: cosplayerName ?? "Cosplayer", isCosplayer: true });
      break;
    case "review_received":
      if (kamekoEmail) recipients.push({ email: kamekoEmail, name: kamekoName ?? "Kameko", isCosplayer: false });
      break;
    case "payout_processed":
      if (kamekoEmail) recipients.push({ email: kamekoEmail, name: kamekoName ?? "Kameko", isCosplayer: false });
      break;
  }

  // Send emails in parallel
  await Promise.all(
    recipients.map(async (recipient) => {
      const result = await sendNotificationEmail(recipient.email, event, payload, recipient.isCosplayer);
      results.push({ to: recipient.email, ...result });
    })
  );

  const allSuccess = results.every((r) => r.success);
  const errors = results.filter((r) => !r.success).map((r) => r.error);

  return new Response(
    JSON.stringify({
      success: allSuccess,
      message: allSuccess ? "Notifications sent" : "Some notifications failed",
      results,
      errors: errors.length > 0 ? errors : undefined,
    }),
    {
      status: allSuccess ? 200 : 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    }
  );
});