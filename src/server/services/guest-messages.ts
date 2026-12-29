import "server-only";
import { env, integrations } from "../env";
import { escapeHtml, sendEmail, sendWhatsApp } from "../notify";
import { fillTemplate } from "@/lib/domain/desk";
import { cleanWord, waNumber } from "@/lib/domain/whatsapp";
import { formatINR } from "@/lib/money";
import { logActivity, type ActivityStatus } from "./activity";
import { signedBookingToken, type BookingDetails } from "./bookings";
import type { Settings } from "./settings";
import { approvedTemplate, recordOutgoing, sendTemplate } from "./whatsapp";

/** The guest's own page for paying and sending ID. The key is a signature, so it can't be guessed. */
export function payUrl(b: { id: string; reference: string }): string {
  return `${env().APP_URL}/pay/${encodeURIComponent(b.reference)}?k=${encodeURIComponent(signedBookingToken(b.id))}`;
}

export const balanceOf = (b: { total_paise: number; amount_paid_paise: number; amount_refunded_paise: number }) =>
  Math.max(0, b.total_paise - (b.amount_paid_paise - b.amount_refunded_paise));

export function templateVars(b: BookingDetails, s: Settings, extra: Record<string, string> = {}): Record<string, string> {
  return {
    name: b.guest_name.split(" ")[0],
    room: b.room_name_en,
    balance: formatINR(balanceOf(b)),
    amount: formatINR(b.amount_paid_paise),
    link: payUrl(b),
    phone: s.contact.phones[0] ?? "",
    ssid: s.automations.wifi.ssid,
    pass: s.automations.wifi.pass,
    review_link: s.automations.checkout.review_link,
    ...extra,
  };
}

/** A template made by hand in Meta for a kind of message, if one is set in WHATSAPP_TEMPLATES. */
function handMadeTemplate(kind: string): string | null {
  try {
    const map = JSON.parse(env().WHATSAPP_TEMPLATES || "{}") as Record<string, unknown>;
    return typeof map[kind] === "string" && map[kind] ? (map[kind] as string) : null;
  } catch {
    return null;
  }
}

/** Sends the approved message for this wording. Null when there is none, so staff send it themselves. */
async function sendApproved(b: BookingDetails, kind: string, text: string, template: string, vars: Record<string, string>) {
  const to = waNumber(b.guest_phone);
  if (!to || !integrations.whatsapp()) return null;
  const approved = await approvedTemplate(template);
  if (approved) return { to, ...(await sendTemplate(to, approved, vars, b.id)) };
  const name = handMadeTemplate(kind);
  if (!name) return null;
  // Its variables must be in the order they appear in our text.
  const parameters = [...template.matchAll(/\{(\w+)\}/g)].map((m) => ({ type: "text", text: cleanWord(vars[m[1]]) }));
  const r = await sendWhatsApp(to, name, { type: "template", template: { name, language: { code: "en" }, components: [{ type: "body", parameters }] } }, b.id);
  return { to, ...r, text };
}

const RESULT: Record<"sent" | "failed" | "not_configured", ActivityStatus> = { sent: "sent", failed: "failed", not_configured: "not_connected" };

/**
 * Sends a message on the chosen channels and records what really happened.
 * A WhatsApp message we can't send automatically is kept as "ready", so staff can send it with one tap.
 */
export async function deliver(
  b: BookingDetails,
  kind: string,
  title: string,
  template: string,
  vars: Record<string, string>,
  /** `manual` leaves the WhatsApp message for staff to send. */
  channels: { whatsapp?: boolean; manual?: boolean; email?: boolean; subject?: string },
): Promise<void> {
  const text = fillTemplate(template, vars);
  if (channels.whatsapp && b.guest_phone) {
    const r = channels.manual ? null : await sendApproved(b, kind, text, template, vars);
    if (r) {
      const activityId = await logActivity(null, b.id, { channel: "whatsapp", kind, body: r.error ? `${title} · ${r.error}` : title, status: RESULT[r.result], message: r.text });
      if (r.waId) await recordOutgoing({ waId: r.waId, contact: r.to, kind, body: r.text, bookingId: b.id, activityId });
    } else {
      await logActivity(null, b.id, { channel: "whatsapp", kind, body: `${title} · send it with the button`, status: "ready", message: text });
    }
  }
  if (channels.email && b.guest_email) {
    const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.7;color:#1e293d;max-width:560px;margin:auto;padding:24px">${escapeHtml(text).replace(/\n/g, "<br>").replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>')}<p style="color:#64748b;font-size:13px;margin-top:28px">Ananta Vihara, Thirukolur</p></div>`;
    const r = await sendEmail(kind, { to: b.guest_email, subject: channels.subject ?? "Your stay at Ananta Vihara", html, text }, b.id);
    await logActivity(null, b.id, { channel: "email", kind, body: `${title} · ${b.guest_email}`, status: RESULT[r], message: text });
  }
}
