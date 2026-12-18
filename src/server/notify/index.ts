import { env, integrations } from "../env";
import { q } from "../db";

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  attachments?: { filename: string; content: Buffer }[];
}

async function logAttempt(notificationId: string, status: string, providerId: string | null, response: unknown, error?: string) {
  await q(`insert into notification_logs (notification_id, status, provider_message_id, response) values ($1,$2,$3,$4)`, [
    notificationId, status, providerId, JSON.stringify(response ?? null),
  ]);
  await q(
    `update notifications set status = $2, attempts = attempts + 1, last_error = $3, sent_at = case when $2 = 'sent' then now() else sent_at end where id = $1`,
    [notificationId, status, error ?? null],
  );
}

async function enqueue(channel: "email" | "whatsapp", template: string, recipient: string, bookingId: string | null, payload: unknown) {
  const [row] = await q<{ id: string }>(
    `insert into notifications (channel, template, recipient, booking_id, payload) values ($1,$2,$3,$4,$5) returning id`,
    [channel, template, recipient, bookingId, JSON.stringify(payload)],
  );
  return row.id;
}

/** Sends an email through Resend. Records "not_configured" (never a fake success) when no key is set. */
export async function sendEmail(template: string, msg: EmailMessage, bookingId: string | null = null): Promise<"sent" | "failed" | "not_configured"> {
  const id = await enqueue("email", template, msg.to, bookingId, { subject: msg.subject });
  if (!integrations.email()) {
    await logAttempt(id, "not_configured", null, null, "RESEND_API_KEY not set");
    // Local development only: show what would have been sent, so flows like OTP can be exercised.
    if (env().APP_ENV === "development" && process.env.NODE_ENV === "development") console.info(`[email:dev] to=${msg.to} subject=${msg.subject}\n${msg.text}`);
    return "not_configured";
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env().RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: env().EMAIL_FROM,
        to: [msg.to],
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
        attachments: msg.attachments?.map((a) => ({ filename: a.filename, content: a.content.toString("base64") })),
      }),
      signal: AbortSignal.timeout(15_000),
    });
    const body = (await res.json().catch(() => null)) as { id?: string; message?: string } | null;
    if (!res.ok) {
      await logAttempt(id, "failed", null, body, body?.message ?? `HTTP ${res.status}`);
      return "failed";
    }
    await logAttempt(id, "sent", body?.id ?? null, body);
    return "sent";
  } catch (e) {
    await logAttempt(id, "failed", null, null, (e as Error).message);
    return "failed";
  }
}

/**
 * WhatsApp Business Cloud API template message. Business-initiated messages
 * must use a template approved in Meta Business Manager.
 */
export async function sendWhatsAppTemplate(
  to: string,
  template: string,
  bodyParams: string[],
  bookingId: string | null = null,
  languageCode = "en",
): Promise<"sent" | "failed" | "not_configured"> {
  const phone = to.replace(/[^0-9]/g, "");
  const id = await enqueue("whatsapp", template, phone, bookingId, { bodyParams });
  if (!integrations.whatsapp()) {
    await logAttempt(id, "not_configured", null, null, "WhatsApp Business API not configured");
    return "not_configured";
  }
  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${env().WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env().WHATSAPP_ACCESS_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: phone,
        type: "template",
        template: {
          name: template,
          language: { code: languageCode },
          components: [{ type: "body", parameters: bodyParams.map((text) => ({ type: "text", text })) }],
        },
      }),
      signal: AbortSignal.timeout(15_000),
    });
    const body = (await res.json().catch(() => null)) as { messages?: { id: string }[]; error?: { message: string } } | null;
    if (!res.ok) {
      await logAttempt(id, "failed", null, body, body?.error?.message ?? `HTTP ${res.status}`);
      return "failed";
    }
    await logAttempt(id, "sent", body?.messages?.[0]?.id ?? null, body);
    return "sent";
  } catch (e) {
    await logAttempt(id, "failed", null, null, (e as Error).message);
    return "failed";
  }
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
