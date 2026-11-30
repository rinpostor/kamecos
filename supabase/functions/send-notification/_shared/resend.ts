import { RESEND_API_KEY } from "./env.ts";

const RESEND_BASE_URL = "https://api.resend.com/emails";

export async function sendEmail({
  to,
  subject,
  html,
  text,
}: {
  to: string;
  subject: string;
  html: string;
  text?: string;
}): Promise<{ success: boolean; id?: string; error?: string }> {
  if (!RESEND_API_KEY) {
    return { success: false, error: "RESEND_API_KEY not configured" };
  }

  const response = await fetch(RESEND_BASE_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "Kamecos <notifications@kamecos.id>",
      to,
      subject,
      html,
      text,
    }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    return {
      success: false,
      error: `Resend API error: ${response.status} - ${JSON.stringify(errorData)}`,
    };
  }

  const data = await response.json();
  return { success: true, id: data.id };
}

export async function sendBulkEmails(
  emails: Array<{ to: string; subject: string; html: string; text?: string }>
): Promise<Array<{ success: boolean; id?: string; error?: string }>> {
  return Promise.all(emails.map(sendEmail));
}