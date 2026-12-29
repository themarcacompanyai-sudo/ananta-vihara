import "server-only";
import { z } from "zod";
import { phoneKey } from "@/lib/domain/desk";
import { canReply, cleanWord, fillBody, metaBody, waNumber, WA_EXAMPLES, WA_KINDS, type WaKind } from "@/lib/domain/whatsapp";
import { q } from "../db";
import { env, integrations, whatsappAppSecret, whatsappVerifyToken } from "../env";
import { AppError } from "../errors";
import { sendWhatsApp } from "../notify";
import { updateSetting } from "../services/admin-settings";
import { audit } from "../services/audit";
import { getSettings } from "../services/settings";
import { connectAndCheck, currentTexts, listTemplates, markSeen, recordOutgoing, registerNumber, replyTo, sendTemplate, submitTemplates, syncTemplates } from "../services/whatsapp";
import { action } from "./action";

export type TemplateState = "approved" | "waiting" | "rejected" | "stopped" | "new" | "invalid";
export interface TemplateRow { kind: WaKind; label: string; when: string; preview: string; state: TemplateState; note: string; marketing: boolean }
export interface WaMessage { id: string; mine: boolean; body: string; at: string; status: string; error: string; file: boolean }
export interface WaChat { contact: string; name: string; reference: string | null; unread: number; open: boolean; messages: WaMessage[] }

const state = (s: string): TemplateState => (s === "APPROVED" ? "approved" : ["PENDING", "IN_APPEAL"].includes(s) ? "waiting" : s === "REJECTED" ? "rejected" : s === "DELETED" ? "new" : "stopped");
const BEST: TemplateState[] = ["approved", "waiting", "stopped", "rejected", "new"];

async function templateRows(): Promise<TemplateRow[]> {
  const [texts, saved] = [currentTexts(await getSettings()), await listTemplates()];
  return (Object.keys(WA_KINDS) as WaKind[]).map((kind) => {
    const { body, error } = metaBody(texts[kind]);
    const t = saved.filter((x) => x.body === body).sort((a, b) => BEST.indexOf(state(a.status)) - BEST.indexOf(state(b.status)))[0];
    return {
      kind, ...WA_KINDS[kind], preview: fillBody(body, WA_EXAMPLES), state: error ? "invalid" : t ? state(t.status) : "new",
      note: error ?? (t && t.status !== "APPROVED" ? t.reason.replace(/_/g, " ").toLowerCase() : ""), marketing: t?.category === "MARKETING",
    };
  });
}

async function chats(): Promise<WaChat[]> {
  const rows = await q<{ id: string; contact: string; contact_name: string; direction: string; body: string; status: string; error: string; media_id: string | null; sent_at: Date; seen_at: Date | null }>(
    `select id, contact, contact_name, direction, body, status, error, media_id, sent_at, seen_at from whatsapp_messages
      where body <> '' and contact <> '' and kind <> 'staff_booking' order by sent_at desc, id limit 500`);
  const by = Map.groupBy(rows, (r) => r.contact);
  const people = by.size
    ? await q<{ phone_key: string; name: string; reference: string | null }>(
        `select distinct on (g.phone_key) g.phone_key, g.full_name as name, b.reference
           from guests g left join bookings b on b.guest_id = g.id and b.status not in ('cancelled','expired')
          where g.phone_key = any($1::text[]) order by g.phone_key, b.created_at desc nulls last`, [[...by.keys()].map(phoneKey)])
    : [];
  return [...by].map(([contact, list]) => {
    const p = people.find((x) => x.phone_key === phoneKey(contact));
    const heard = list.find((m) => m.direction === "in");
    return {
      contact, name: p?.name || heard?.contact_name || "", reference: p?.reference ?? null,
      unread: list.filter((m) => m.direction === "in" && !m.seen_at).length, open: canReply(heard?.sent_at ?? null),
      messages: list.slice(0, 60).reverse().map((m) => ({ id: m.id, mine: m.direction === "out", body: m.body, at: new Date(m.sent_at).toISOString(), status: m.status, error: m.error, file: Boolean(m.media_id) })),
    };
  });
}

export async function whatsappBoard() {
  const s = await getSettings();
  const [templates, list] = [await templateRows(), await chats()];
  return {
    values: [
      { name: "WHATSAPP_PHONE_NUMBER_ID", where: "Step 1. Try it out: “Phone number ID”", set: Boolean(env().WHATSAPP_PHONE_NUMBER_ID) },
      { name: "WHATSAPP_BUSINESS_ACCOUNT_ID", where: "Step 1. Try it out: “Messaging account ID” or “WhatsApp Business Account ID”", set: Boolean(env().WHATSAPP_BUSINESS_ACCOUNT_ID) },
      { name: "WHATSAPP_ACCESS_TOKEN", where: "Business Settings: System users → Generate token", set: Boolean(env().WHATSAPP_ACCESS_TOKEN) },
      { name: "WHATSAPP_APP_SECRET", where: "App settings → Basic: “App secret”", set: Boolean(whatsappAppSecret()) },
      { name: "WHATSAPP_WEBHOOK_VERIFY_TOKEN", where: "Any long word you make up", set: Boolean(whatsappVerifyToken()) },
    ],
    connected: integrations.whatsappTemplates(), webhook: integrations.whatsappWebhook(), webhookUrl: `${env().APP_URL}/api/v1/webhooks/whatsapp`,
    confirmations: s.features.whatsapp_notifications, alerts: s.whatsapp?.alerts ?? { on: false, phones: [] }, templates, chats: list,
  };
}
export type WhatsAppBoard = Awaited<ReturnType<typeof whatsappBoard>>;

const contact = z.string().regex(/^\d{8,15}$/);
const none = z.object({});
const mobile = z.string().trim().transform((p, ctx) => {
  const n = waNumber(p);
  if (!n) ctx.addIssue({ code: "custom", message: "Enter a full mobile number" });
  return n ?? "";
});

export const whatsappActions = {
  "whatsapp.check": action("automations.manage", none, () => connectAndCheck()),
  "whatsapp.register": action("settings.manage", z.object({ pin: z.string().regex(/^\d{6}$/, "The PIN has six digits") }), async (i, { actor }) => {
    await registerNumber(i.pin);
    await audit(actor, "whatsapp.number_registered", "whatsapp", null);
  }),
  "whatsapp.submit": action("automations.manage", none, async (_i, { actor }) => {
    const r = await submitTemplates();
    await audit(actor, "whatsapp.templates_submitted", "whatsapp", null, { after: { sent: r.sent, failed: r.failed.length } });
    return r;
  }),
  "whatsapp.sync": action("automations.manage", none, () => syncTemplates()),
  "whatsapp.save": action("automations.manage", z.object({ confirmations: z.boolean(), alertsOn: z.boolean(), phones: z.array(z.string().max(24)).max(5) }), async (i, { actor }) => {
    const s = await getSettings();
    const phones = i.phones.map((p) => p.trim()).filter(Boolean);
    const stage = { production: env().APP_ENV === "production" };
    await updateSetting("whatsapp", { alerts: { on: i.alertsOn, phones } }, actor, stage);
    if (i.confirmations !== s.features.whatsapp_notifications) await updateSetting("features", { ...s.features, whatsapp_notifications: i.confirmations }, actor, stage);
  }),
  "whatsapp.test": action("automations.manage", z.object({ phone: mobile }), async (i, { staff, actor }) => {
    const t = (await listTemplates()).find((x) => x.status === "APPROVED");
    // Meta gives every account this ready-made message, so the connection can be tried before our own are approved.
    const r = t ? await sendTemplate(i.phone, t, WA_EXAMPLES) : { ...(await sendWhatsApp(i.phone, "hello_world", { type: "template", template: { name: "hello_world", language: { code: "en_US" } } })), text: "Meta's ready-made test message" };
    if (r.result !== "sent") throw new AppError("whatsapp_api", r.result === "not_configured" ? "WhatsApp isn't connected yet." : (r.error ?? "The message wasn't sent."), 502);
    if (r.waId) await recordOutgoing({ waId: r.waId, contact: i.phone, kind: "test", body: `Test · ${cleanWord(r.text)}`, by: staff.id });
    await audit(actor, "whatsapp.test_sent", "whatsapp", null);
  }),
  "whatsapp.reply": action("automations.manage", z.object({ contact, text: z.string().trim().min(1, "Write a message").max(4000) }), (i, { staff }) => replyTo(i.contact, i.text, staff.id)),
  "whatsapp.seen": action("automations.manage", z.object({ contact }), async (i) => { await markSeen(i.contact); }),
};
