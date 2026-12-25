import { z } from "zod";
import { safeEqual } from "@/server/crypto";
import { env } from "@/server/env";
import { q1 } from "@/server/db";
import { addAdLead } from "@/server/services/ads";

const lead = z.object({
  lead_id: z.string().min(1).max(300), google_key: z.string().max(200), is_test: z.boolean().optional(), campaign_id: z.union([z.number(), z.string()]).optional(), lead_submit_time: z.string().optional(),
  user_column_data: z.array(z.object({ column_id: z.string().max(200).optional(), column_name: z.string().max(200).optional(), string_value: z.string().max(1000).optional() })).max(100).default([]),
});
const no = (status: number, message: string) => Response.json({ message }, { status });

/** A new entry from a Google Ads lead form. */
export async function POST(req: Request) {
  const key = env().GOOGLE_LEADS_WEBHOOK_KEY;
  if (!key) return no(503, "Lead forms are not set up yet");
  const r = lead.safeParse(await req.json().catch(() => null));
  if (!r.success) return no(400, "The lead was not in the expected format");
  if (!safeEqual(r.data.google_key, key)) return no(401, "The key does not match");
  if (r.data.is_test) return Response.json({});
  const answers = Object.fromEntries(r.data.user_column_data.map((c) => [c.column_id || c.column_name || "Answer", c.string_value ?? ""]));
  const id = String(r.data.campaign_id ?? "").replace(/\D/g, "");
  const campaign = id ? ((await q1<{ name: string }>(`select name from ad_campaigns where platform = 'google' and external_id = $1`, [id]))?.name ?? `Campaign ${id}`) : "";
  const at = r.data.lead_submit_time ? new Date(r.data.lead_submit_time) : undefined;
  await addAdLead({
    externalId: `google:${r.data.lead_id}`, source: "google_form", name: answers.FULL_NAME || [answers.FIRST_NAME, answers.LAST_NAME].filter(Boolean).join(" "), phone: answers.PHONE_NUMBER || answers.PHONE_NUMBER_VERIFIED || answers.WORK_PHONE || "", email: answers.EMAIL || answers.WORK_EMAIL || "",
    campaign, answers, at: at && !Number.isNaN(at.getTime()) ? at : undefined,
  });
  return Response.json({});
}
