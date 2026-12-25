import { hmacSha256Hex, safeEqual } from "@/server/crypto";
import { env, integrations } from "@/server/env";
import { addAdLead, graph } from "@/server/services/ads";

/** Meta checks the address once with the verify token from Settings → Integrations. */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const want = env().META_WEBHOOK_VERIFY_TOKEN;
  const ok = Boolean(want) && p.get("hub.mode") === "subscribe" && safeEqual(p.get("hub.verify_token") ?? "", want!);
  return ok ? new Response(p.get("hub.challenge") ?? "", { headers: { "content-type": "text/plain" } }) : new Response("forbidden", { status: 403 });
}

interface Payload { object?: string; entry?: { changes?: { field?: string; value?: { leadgen_id?: string } }[] }[] }
interface FormLead { id: string; created_time?: string; campaign_name?: string; field_data?: { name: string; values: string[] }[] }

/** A new lead-form entry. Meta sends only its ID, signed with the app secret; the details are fetched with our token. */
export async function POST(req: Request) {
  if (!integrations.metaLeads()) return new Response("not configured", { status: 503 });
  const raw = await req.text();
  if (!safeEqual(req.headers.get("x-hub-signature-256") ?? "", `sha256=${hmacSha256Hex(env().META_APP_SECRET!, raw)}`)) return new Response("bad signature", { status: 401 });
  let body: Payload;
  try { body = JSON.parse(raw) as Payload; } catch { return new Response("bad request", { status: 400 }); }
  const ids = (body.entry ?? []).flatMap((e) => e.changes ?? []).filter((c) => c.field === "leadgen").map((c) => String(c.value?.leadgen_id ?? "")).filter((x) => /^\d+$/.test(x));
  try {
    for (const id of ids) {
      const l = await graph<FormLead>(id, { params: { fields: "id,created_time,campaign_name,field_data" } });
      const answers = Object.fromEntries((l.field_data ?? []).map((f) => [f.name.slice(0, 80), f.values.join(", ").slice(0, 500)]));
      const pick = (...keys: string[]) => keys.map((k) => answers[k]).find(Boolean) ?? "";
      await addAdLead({
        externalId: `meta:${id}`, source: "meta_form", name: pick("full_name") || [answers.first_name, answers.last_name].filter(Boolean).join(" "), phone: pick("phone_number", "phone", "whatsapp_number"), email: pick("email"),
        campaign: l.campaign_name ?? "", answers, at: l.created_time ? new Date(l.created_time) : undefined,
      });
    }
  } catch (e) {
    console.error("[meta] lead not saved:", e instanceof Error ? e.message : e);
    return new Response("retry", { status: 500 }); // Meta sends it again.
  }
  return Response.json({ received: ids.length });
}
