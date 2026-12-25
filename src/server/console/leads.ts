import "server-only";
import { z } from "zod";
import { q, q1 } from "../db";
import { AppError, notFound } from "../errors";
import { audit } from "../services/audit";
import { LEAD_SOURCES, LEAD_STAGES, LOST_REASONS, type LeadSource, type LeadStage } from "@/lib/domain/leads";
import { isIsoDate } from "@/lib/dates";
import { action } from "./action";

export interface LeadCard {
  id: string; name: string; phone: string; email: string; source: LeadSource; campaign: string; stage: LeadStage; dates: string; guests: number | null; purpose: string;
  created: string; touched: boolean; followUp: string; lostReason: string; bookingId: string | null; booking: string; checkIn: string; checkOut: string;
}

export async function leadCards(): Promise<LeadCard[]> {
  const rows = await q<{ id: string; full_name: string; phone: string; email: string; source: LeadSource; campaign: string; stage: LeadStage; answers: Record<string, unknown>; check_in: string | null; check_out: string | null; guests_count: number | null; purpose: string; created_at: Date; first_contact_at: Date | null; follow_up_on: string | null; lost_reason: string; booking_id: string | null; reference: string | null }>(
    `select l.*, l.check_in::text, l.check_out::text, l.follow_up_on::text, b.reference from leads l left join bookings b on b.id = l.booking_id
      where l.stage not in ('converted','lost') or l.updated_at > now() - interval '90 days' order by l.created_at desc limit 500`);
  return rows.map((l) => ({
    id: l.id, name: l.full_name, phone: l.phone, email: l.email, source: l.source, campaign: l.campaign, stage: l.stage, dates: typeof l.answers.dates === "string" ? l.answers.dates : "", guests: l.guests_count, purpose: l.purpose,
    created: new Date(l.created_at).toISOString(), touched: l.first_contact_at !== null, followUp: l.follow_up_on ?? "", lostReason: l.lost_reason, bookingId: l.booking_id, booking: l.reference ?? "", checkIn: l.check_in ?? "", checkOut: l.check_out ?? "",
  }));
}

const id = z.object({ id: z.string().uuid() });
const stages = Object.keys(LEAD_STAGES) as [LeadStage, ...LeadStage[]];
const sources = Object.keys(LEAD_SOURCES) as [LeadSource, ...LeadSource[]];

export const leadActions = {
  "leads.add": action("leads.manage", z.object({
    name: z.string().trim().min(2, "Enter a name").max(120), phone: z.string().trim().regex(/^\+?[0-9 ()-]{10,20}$/, "Enter a valid mobile number"), source: z.enum(sources), guests: z.number().int().min(1).max(60).nullable(),
    dates: z.string().trim().max(80).default(""), purpose: z.string().trim().max(80).default(""),
  }), async (i, { actor }) => {
    const r = await q1<{ id: string }>(
      `insert into leads (full_name, phone, source, campaign, guests_count, purpose, answers, first_contact_at, created_by) values ($1,$2,$3,'Added manually',$4,$5,$6::jsonb,now(),$7) returning id`,
      [i.name, i.phone, i.source, i.guests, i.purpose, JSON.stringify({ dates: i.dates }), actor.id]);
    await audit(actor, "lead.created", "lead", r!.id, { after: { name: i.name, source: i.source } });
    return r;
  }),
  /** Opening a lead counts as picking it up, so it stops showing as waiting. */
  "leads.open": action("leads.manage", id, async (i) => {
    const l = await q1<{ id: string }>(`update leads set first_contact_at = coalesce(first_contact_at, now()) where id = $1 returning id`, [i.id]);
    if (!l) throw notFound("Lead");
    return q<{ id: string; who: string; body: string; at: Date }>(`select n.id, coalesce(nullif(p.full_name,''), p.email, 'Staff') as who, n.body, n.created_at as at from lead_notes n left join profiles p on p.id = n.created_by where n.lead_id = $1 order by n.created_at`, [i.id]);
  }),
  "leads.move": action("leads.manage", id.extend({ stage: z.enum(stages), reason: z.enum(LOST_REASONS).optional() }), async (i, { actor }) => {
    if (i.stage === "lost" && !i.reason) throw new AppError("reason", "Choose why the lead was lost", 422);
    const l = await q1<{ full_name: string; stage: string }>(`select full_name, stage from leads where id = $1`, [i.id]);
    if (!l) throw notFound("Lead");
    await q(`update leads set stage = $2, lost_reason = $3, first_contact_at = coalesce(first_contact_at, now()) where id = $1`, [i.id, i.stage, i.stage === "lost" ? i.reason! : ""]);
    await audit(actor, "lead.moved", "lead", i.id, { before: { name: l.full_name, stage: l.stage }, after: { name: l.full_name, stage: i.stage, ...(i.reason && { reason: i.reason }) } });
  }),
  "leads.follow-up": action("leads.manage", id.extend({ on: z.string().refine((d) => d === "" || isIsoDate(d), "Choose a date") }), async (i) => {
    if (!(await q1(`update leads set follow_up_on = $2 where id = $1 returning id`, [i.id, i.on || null]))) throw notFound("Lead");
  }),
  "leads.note": action("leads.manage", id.extend({ text: z.string().trim().min(1, "Write a note").max(2000) }), async (i, { actor }) => {
    if (!(await q1(`select 1 from leads where id = $1`, [i.id]))) throw notFound("Lead");
    await q(`insert into lead_notes (lead_id, body, created_by) values ($1,$2,$3)`, [i.id, i.text, actor.id]);
  }),
};
