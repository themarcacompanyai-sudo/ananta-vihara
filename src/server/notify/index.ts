import { env, integrations } from "../env";
import { q } from "../db";
import { wa } from "../services/whatsapp-api";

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

export interface WhatsAppResult { result: "sent" | "failed" | "not_configured"; waId?: string; error?: string }

/**
 * Sends one WhatsApp message through Meta's Cloud API and logs the attempt.
 * "sent" means Meta accepted it; delivery is reported later to the webhook.
 */
export async function sendWhatsApp(to: string, label: string, message: Record<string, unknown>, bookingId: string | null = null): Promise<WhatsAppResult> {
  const phone = to.replace(/\D/g, "");
  const id = await enqueue("whatsapp", label, phone, bookingId, {});
  if (!integrations.whatsapp()) {
    await logAttempt(id, "not_configured", null, null, "WhatsApp Business API not configured");
    return { result: "not_configured" };
  }
  let r: { messages?: { id: string }[] };
  try {
    r = await wa(`${encodeURIComponent(env().WHATSAPP_PHONE_NUMBER_ID!)}/messages`, { json: { messaging_product: "whatsapp", recipient_type: "individual", to: phone, ...message } });
  } catch (e) {
    const error = (e as Error).message;
    await logAttempt(id, "failed", null, null, error);
    return { result: "failed", error };
  }
  const waId = r.messages?.[0]?.id;
  await logAttempt(id, "sent", waId ?? null, r);
  return { result: "sent", waId };
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
