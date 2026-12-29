import "server-only";
import { formatDate } from "@/lib/dates";
import { canReply, fillBody, metaBody, bodyWords, cleanWord, waNumber, waReason, ADVANCE_TEXT, CONFIRMATION_TEXT, STAFF_BOOKING_TEXT, WA_EXAMPLES, WA_KINDS, type WaKind } from "@/lib/domain/whatsapp";
import { sha256 } from "../crypto";
import { q, q1 } from "../db";
import { env, integrations } from "../env";
import { AppError } from "../errors";
import { sendWhatsApp } from "../notify";
import { getBookingDetails } from "./bookings";
import { getSettings, type Settings } from "./settings";
import { wa } from "./whatsapp-api";

export interface WaTemplate { id: string; kind: string; name: string; language: string; body: string; status: string; category: string; reason: string; updated_at: Date }

/** The wording of every message as it stands now. */
export function currentTexts(s: Settings): Record<WaKind, string> {
  const a = s.automations;
  return {
    confirmation: CONFIRMATION_TEXT, advance_link: ADVANCE_TEXT, welcome: a.welcome.text, wifi: a.wifi.text, balance: a.balance.text,
    reminder: a.reminders.text, thanks: a.thanks.text, checkout: a.checkout.text, staff_booking: STAFF_BOOKING_TEXT,
  };
}

const COLUMNS = "id, kind, name, language, body, status, category, reason, updated_at";
export const listTemplates = () => q<WaTemplate>(`select ${COLUMNS} from whatsapp_templates order by updated_at desc`);

/** Meta's approval belongs to exact wording, so a changed message isn't sent until its new wording is approved. */
export async function approvedTemplate(text: string): Promise<WaTemplate | null> {
  const { body, error } = metaBody(text);
  return error ? null : q1<WaTemplate>(`select ${COLUMNS} from whatsapp_templates where body = $1 and status = 'APPROVED' order by updated_at desc limit 1`, [body]);
}

interface MetaTemplate { id: string; name: string; language: string; status: string; category?: string; rejected_reason?: string; components?: { type: string; text?: string }[] }
const OURS = new RegExp(`^av_(${Object.keys(WA_KINDS).join("|")})_[0-9a-f]{6}$`);
const account = () => encodeURIComponent(env().WHATSAPP_BUSINESS_ACCOUNT_ID!);
const phoneId = () => encodeURIComponent(env().WHATSAPP_PHONE_NUMBER_ID!);

function needAccount() {
  if (!integrations.whatsappTemplates()) throw new AppError("not_configured", "WhatsApp isn't connected yet. Add the values from Meta in Vercel first.", 503);
}

/** Copies the state of our templates from Meta. */
export async function syncTemplates(): Promise<void> {
  needAccount();
  const found: MetaTemplate[] = [];
  let after = "";
  for (let page = 0; page < 10; page++) {
    const r = await wa<{ data?: MetaTemplate[]; paging?: { cursors?: { after?: string }; next?: string } }>(`${account()}/message_templates`, {
      params: { fields: "id,name,language,status,category,rejected_reason,components", limit: "100", ...(after ? { after } : {}) },
    });
    found.push(...(r.data ?? []).filter((t) => OURS.test(t.name)));
    after = r.paging?.next ? (r.paging.cursors?.after ?? "") : "";
    if (!after) break;
  }
  for (const t of found) {
    const body = t.components?.find((c) => c.type.toUpperCase() === "BODY")?.text ?? "";
    await saveTemplate({ kind: OURS.exec(t.name)![1], name: t.name, language: t.language, body, status: t.status, category: t.category ?? "UTILITY", reason: t.rejected_reason && t.rejected_reason !== "NONE" ? t.rejected_reason : "" });
  }
  // Removed at Meta, or belonging to an account used before.
  await q(`update whatsapp_templates set status = 'DELETED' where not (name = any($1::text[])) and status <> 'DELETED'`, [found.map((t) => t.name)]);
}

const saveTemplate = (t: Pick<WaTemplate, "kind" | "name" | "language" | "body" | "status" | "category" | "reason">) =>
  q(
    `insert into whatsapp_templates (kind, name, language, body, status, category, reason) values ($1,$2,$3,$4,$5,$6,$7)
     on conflict (name, language) do update set body = excluded.body, status = excluded.status, category = excluded.category, reason = excluded.reason`,
    [t.kind, t.name, t.language, t.body, t.status.toUpperCase(), t.category.toUpperCase(), t.reason]);

export interface SubmitResult { sent: number; failed: { label: string; reason: string }[] }

/** Sends every message Meta hasn't seen yet for approval. Meta decides, usually within a day. */
export async function submitTemplates(): Promise<SubmitResult> {
  await syncTemplates();
  const known = new Set((await listTemplates()).filter((t) => t.status !== "DELETED").map((t) => t.body));
  const todo: { kind: WaKind; body: string }[] = [];
  const failed: SubmitResult["failed"] = [];
  for (const [kind, text] of Object.entries(currentTexts(await getSettings())) as [WaKind, string][]) {
    const { body, error } = metaBody(text);
    if (error) failed.push({ label: WA_KINDS[kind].label, reason: error });
    else if (!known.has(body)) {
      known.add(body);
      todo.push({ kind, body });
    }
  }
  const results = await Promise.all(todo.map(async ({ kind, body }) => {
    const name = `av_${kind}_${sha256(body).slice(0, 6)}`;
    const words = bodyWords(body);
    try {
      const r = await wa<{ status?: string; category?: string }>(`${account()}/message_templates`, {
        json: {
          name, language: "en", category: "UTILITY", parameter_format: "NAMED",
          components: [{ type: "BODY", text: body, ...(words.length ? { example: { body_text_named_params: words.map((w) => ({ param_name: w, example: WA_EXAMPLES[w] })) } } : {}) }],
        },
      });
      await saveTemplate({ kind, name, language: "en", body, status: r.status ?? "PENDING", category: r.category ?? "UTILITY", reason: "" });
      return null;
    } catch (e) {
      if (!(e instanceof AppError)) throw e;
      return { label: WA_KINDS[kind].label, reason: e.message };
    }
  }));
  const refused = results.filter((r) => r !== null);
  return { sent: todo.length - refused.length, failed: [...failed, ...refused] };
}

const RANK = `case %s when 'sent' then 1 when 'delivered' then 2 when 'read' then 3 when 'failed' then 4 else 0 end`;

/** A failed message goes back to the booking, so staff can send it by hand. */
const failActivity = (waId: string) =>
  q(`update booking_activity a set status = 'failed' from whatsapp_messages m where m.wa_id = $1 and m.status = 'failed' and a.id = m.activity_id and a.status = 'sent'`, [waId]);

interface Outgoing { waId: string; contact: string; kind: string; body: string; bookingId?: string | null; activityId?: string | null; by?: string | null }

/** Keeps what was sent. Meta's delivery report can arrive first, so this never lowers a status. */
export async function recordOutgoing(m: Outgoing): Promise<void> {
  await q(
    `insert into whatsapp_messages (wa_id, contact, direction, kind, body, booking_id, activity_id, sent_by) values ($1,$2,'out',$3,$4,$5,$6,$7)
     on conflict (wa_id) do update set contact = excluded.contact, kind = excluded.kind, body = excluded.body, booking_id = excluded.booking_id, activity_id = excluded.activity_id, sent_by = excluded.sent_by`,
    [m.waId, m.contact, m.kind, m.body, m.bookingId ?? null, m.activityId ?? null, m.by ?? null]);
  if (m.activityId) await failActivity(m.waId);
}

/** Sends an approved message. `text` is exactly what the person receives. */
export async function sendTemplate(to: string, t: Pick<WaTemplate, "name" | "language" | "body">, vars: Record<string, string>, bookingId: string | null = null) {
  const words = bodyWords(t.body);
  const text = fillBody(t.body, vars);
  const r = await sendWhatsApp(to, t.name, {
    type: "template",
    template: { name: t.name, language: { code: t.language }, ...(words.length ? { components: [{ type: "body", parameters: words.map((w) => ({ type: "text", parameter_name: w, text: cleanWord(vars[w]) })) }] } : {}) },
  }, bookingId);
  return { ...r, text };
}

/** Tells the team about a new request from the website. Never throws. */
export async function alertStaff(bookingId: string): Promise<void> {
  try {
    const s = await getSettings();
    const alerts = s.whatsapp?.alerts;
    if (!alerts?.on || !alerts.phones.length || !integrations.whatsapp()) return;
    const [t, b] = await Promise.all([approvedTemplate(STAFF_BOOKING_TEXT), getBookingDetails(bookingId)]);
    if (!t || !b) return;
    const vars = {
      reference: b.reference, name: b.guest_name, phone: b.guest_phone ?? "not given", room: b.room_name_en, check_in: formatDate(b.check_in), check_out: formatDate(b.check_out),
      guests: `${b.adults} ${b.adults === 1 ? "adult" : "adults"}${b.children ? `, ${b.children} ${b.children === 1 ? "child" : "children"}` : ""}`,
    };
    await Promise.all(alerts.phones.map(async (p) => {
      const to = waNumber(p);
      if (!to) return;
      const r = await sendTemplate(to, t, vars, b.id);
      if (r.waId) await recordOutgoing({ waId: r.waId, contact: to, kind: "staff_booking", body: r.text, bookingId: b.id });
    }));
  } catch (e) {
    console.error("[whatsapp] staff alert failed", bookingId, e instanceof Error ? e.message : e);
  }
}

/** An ordinary reply, possible for a day after the guest last wrote. */
export async function replyTo(contact: string, text: string, by: string): Promise<void> {
  const last = await q1<{ at: Date | null }>(`select max(sent_at) as at from whatsapp_messages where contact = $1 and direction = 'in'`, [contact]);
  if (!canReply(last?.at ?? null)) throw new AppError("reply_closed", waReason(131047, ""), 409);
  const r = await sendWhatsApp(contact, "reply", { type: "text", text: { body: text, preview_url: true } });
  if (r.result !== "sent" || !r.waId) throw new AppError("whatsapp_api", r.error ?? "The message wasn't sent.", 502);
  await recordOutgoing({ waId: r.waId, contact, kind: "reply", body: text, by });
  await markSeen(contact);
}

export const markSeen = (contact: string) => q(`update whatsapp_messages set seen_at = now() where contact = $1 and direction = 'in' and seen_at is null`, [contact]);

export interface WaCheck { number: string; name: string; quality: string; status: string; account: string; webhook: boolean }

/** Asks Meta about the number and account, and makes sure this app receives the account's messages. */
export async function connectAndCheck(): Promise<WaCheck> {
  needAccount();
  const [phone, acc, phones] = await Promise.all([
    wa<{ display_phone_number?: string; verified_name?: string; quality_rating?: string; status?: string }>(phoneId(), { params: { fields: "display_phone_number,verified_name,quality_rating,status" } }),
    wa<{ name?: string }>(account(), { params: { fields: "id,name" } }),
    wa<{ data?: { id: string }[] }>(`${account()}/phone_numbers`, { params: { fields: "id", limit: "100" } }),
  ]);
  if (!(phones.data ?? []).some((p) => p.id === env().WHATSAPP_PHONE_NUMBER_ID)) {
    throw new AppError("whatsapp_mismatch", "The Phone number ID belongs to a different WhatsApp account than the account ID. Copy both again from the same Try it out page.", 409);
  }
  // Without this, Meta accepts the address but sends nothing to it. Repeating it changes nothing.
  if (integrations.whatsappWebhook()) await wa(`${account()}/subscribed_apps`, { method: "POST" });
  return {
    number: phone.display_phone_number ?? "", name: phone.verified_name ?? "", quality: phone.quality_rating ?? "UNKNOWN", status: phone.status ?? "UNKNOWN",
    account: acc.name ?? "", webhook: integrations.whatsappWebhook(),
  };
}

export async function registerNumber(pin: string): Promise<void> {
  needAccount();
  await wa(`${phoneId()}/register`, { json: { messaging_product: "whatsapp", pin } });
}

// ---------------------------------------------------------------------------
// What Meta reports: delivery, replies and template decisions
// ---------------------------------------------------------------------------

interface Media { id?: string; caption?: string; filename?: string }
interface Inbound {
  from?: string; id?: string; timestamp?: string; type?: string; text?: { body?: string }; button?: { text?: string };
  interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } }; reaction?: { emoji?: string };
  image?: Media; video?: Media; audio?: Media; document?: Media; sticker?: Media; location?: { latitude?: number; longitude?: number; name?: string };
}
interface Status { id?: string; status?: string; recipient_id?: string; timestamp?: string; errors?: { code?: number; title?: string; message?: string; error_data?: { details?: string } }[] }
interface Value {
  metadata?: { phone_number_id?: string }; contacts?: { wa_id?: string; profile?: { name?: string } }[]; messages?: Inbound[]; statuses?: Status[];
  event?: string; message_template_name?: string; message_template_language?: string; reason?: string; rejection_info?: { reason?: string };
}
export interface WaPayload { object?: string; entry?: { changes?: { field?: string; value?: Value }[] }[] }

const MEDIA = { image: "Photo", video: "Video", audio: "Voice message", document: "Document", sticker: "Sticker" } as const;

function describe(m: Inbound): { kind: string; body: string; mediaId: string | null } {
  const type = m.type ?? "unknown";
  if (type in MEDIA) {
    const key = type as keyof typeof MEDIA;
    return { kind: type, body: [MEDIA[key], m[key]?.filename, m[key]?.caption].filter(Boolean).join(" · "), mediaId: m[key]?.id ?? null };
  }
  const body = m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title
    ?? (type === "reaction" ? `Reacted ${m.reaction?.emoji ?? ""}`.trim() : null)
    ?? (type === "location" && m.location ? `Location · https://www.google.com/maps?q=${Number(m.location.latitude)},${Number(m.location.longitude)}` : null)
    ?? "A message WhatsApp can't show here. Ask the guest to send it as text.";
  return { kind: type, body, mediaId: null };
}

const at = (unix: string | undefined) => (unix && /^\d{9,11}$/.test(unix) ? new Date(Number(unix) * 1000) : new Date());
const STATES = ["sent", "delivered", "read", "failed"];

/** Saves what Meta reports. Repeated reports change nothing, because Meta may send each one more than once. */
export async function handleWhatsApp(p: WaPayload): Promise<number> {
  let n = 0;
  for (const { field, value: v } of (p.entry ?? []).flatMap((e) => e.changes ?? [])) {
    if (!v) continue;
    if (field === "message_template_status_update" && v.message_template_name && OURS.test(v.message_template_name)) {
      const event = (v.event ?? "").toUpperCase();
      const reason = v.rejection_info?.reason ?? (v.reason && v.reason !== "NONE" ? v.reason : "");
      // A warning; the message can still be sent.
      if (event && event !== "FLAGGED") {
        await q(`update whatsapp_templates set status = $3, reason = $4 where name = $1 and language = $2`, [v.message_template_name, v.message_template_language ?? "en", event === "REINSTATED" ? "APPROVED" : event, reason.slice(0, 500)]);
        n++;
      }
    }
    // Another number on the same account isn't ours to show.
    if (field !== "messages" || v.metadata?.phone_number_id !== env().WHATSAPP_PHONE_NUMBER_ID) continue;
    for (const m of v.messages ?? []) {
      const contact = (m.from ?? "").replace(/\D/g, "");
      if (!m.id || !contact) continue;
      const d = describe(m);
      const name = v.contacts?.find((c) => c.wa_id === m.from)?.profile?.name ?? "";
      await q(
        `insert into whatsapp_messages (wa_id, contact, contact_name, direction, kind, body, media_id, status, sent_at) values ($1,$2,$3,'in',$4,$5,$6,'received',$7) on conflict (wa_id) do nothing`,
        [m.id, contact, name.slice(0, 120), d.kind.slice(0, 30), d.body.slice(0, 4096), d.mediaId, at(m.timestamp)]);
      n++;
    }
    for (const s of v.statuses ?? []) {
      if (!s.id || !s.status || !STATES.includes(s.status)) continue;
      const e = s.errors?.[0];
      const error = s.status === "failed" ? waReason(e?.code, e?.error_data?.details ?? e?.message ?? e?.title ?? "") : "";
      await q(
        `insert into whatsapp_messages (wa_id, contact, direction, status, error, sent_at) values ($1,$2,'out',$3,$4,$5)
         on conflict (wa_id) do update set status = excluded.status, error = excluded.error
          where ${RANK.replace("%s", "excluded.status")} > ${RANK.replace("%s", "whatsapp_messages.status")}`,
        [s.id, (s.recipient_id ?? "").replace(/\D/g, ""), s.status, error, at(s.timestamp)]);
      if (s.status === "failed") await failActivity(s.id);
      n++;
    }
  }
  return n;
}

const SHOWN = new Set(["image/jpeg", "image/png", "image/webp"]);

/** A picture or file a guest sent. Meta keeps it for seven days; the site doesn't store a copy. */
export async function guestFile(messageId: string): Promise<Response> {
  const m = await q1<{ media_id: string | null }>(`select media_id from whatsapp_messages where id = $1 and direction = 'in'`, [messageId]);
  if (!m?.media_id || !/^\d+$/.test(m.media_id)) throw new AppError("not_found", "This message has no file.", 404);
  if (!integrations.whatsapp()) throw new AppError("not_configured", "WhatsApp isn't connected.", 503);
  const info = await wa<{ url?: string }>(m.media_id, { params: { phone_number_id: env().WHATSAPP_PHONE_NUMBER_ID! } })
    .catch(() => { throw new AppError("gone", "Meta no longer has this file. It keeps files for seven days.", 410); });
  const url = URL.canParse(info.url ?? "") ? new URL(info.url!) : null;
  // The token goes only to Meta's own file servers.
  if (!url || url.protocol !== "https:" || !/(^|\.)(fbsbx\.com|facebook\.com|whatsapp\.net)$/.test(url.hostname)) throw new AppError("whatsapp_api", "Meta sent an unexpected file address.", 502);
  const f = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(20_000), headers: { authorization: `Bearer ${env().WHATSAPP_ACCESS_TOKEN}`, "user-agent": "ananta-vihara" } }).catch(() => null);
  if (!f?.ok || !f.body) throw new AppError("whatsapp_api", "Meta didn't send the file. Try again.", 502);
  const type = (f.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  const show = SHOWN.has(type);
  return new Response(f.body, {
    headers: { "content-type": show ? type : "application/octet-stream", "content-disposition": show ? "inline" : `attachment; filename="whatsapp-file"`, "x-content-type-options": "nosniff", "cache-control": "private, no-store" },
  });
}
