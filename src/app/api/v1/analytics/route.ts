import { z } from "zod";
import { route, body } from "@/server/http";
import { q } from "@/server/db";

const schema = z.object({
  event: z.enum(["internal_click","engaged","enquiry","reservation","return_visit","page_view", "booking_started", "room_view", "article_view", "temple_view", "festival_view", "planner_generated"]),
  path: z.string().max(300).optional(),
  sessionId: z.string().max(64).optional(),
  locale: z.string().max(5).optional(),
  referrer: z.string().max(500).optional(),
  utm_source: z.string().max(80).optional(),
  utm_medium: z.string().max(80).optional(),
  utm_campaign: z.string().max(80).optional(),
  id: z.string().uuid().optional(),
});

/** Cookieless first-party analytics beacon. Stores no IP or personal data. */
export const POST = route(
  async (req) => {
    const e = await body(req, schema);
    let refHost: string | null = null;
    try {
      refHost = e.referrer ? new URL(e.referrer).host : null;
    } catch {}
    if (refHost && refHost === req.headers.get("host")) refHost = null;
    const col = { room_view: "room_id", booking_started: "room_id", article_view: "article_id", temple_view: "temple_id", festival_view: "festival_id" }[e.event as string];
    await q(
      `insert into analytics_events (event_type, path, session_id, locale, referrer_host, utm_source, utm_medium, utm_campaign ${col ? `, ${col}` : ""})
       values ($1,$2,$3,$4,$5,$6,$7,$8 ${col ? ", $9" : ""})`,
      [e.event, e.path ?? null, e.sessionId ?? null, e.locale ?? null, refHost, e.utm_source ?? null, e.utm_medium ?? null, e.utm_campaign ?? null, ...(col ? [e.id ?? null] : [])],
    );
    return new Response(null, { status: 204 });
  },
  { rate: { bucket: "analytics", limit: 120, windowSeconds: 60 } },
);
