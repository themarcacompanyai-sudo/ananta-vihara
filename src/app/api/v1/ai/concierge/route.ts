import { body, ok, route } from "@/server/http";
import { conciergeRequestSchema, runConcierge } from "@/server/ai/concierge";
import { getSettings } from "@/server/services/settings";
import { AppError } from "@/server/errors";
import { q } from "@/server/db";

export const maxDuration = 60;

export const POST = route(
  async (req) => {
    if (!(await getSettings()).features.ai_concierge) throw new AppError("disabled", "The assistant is turned off.", 503);
    const input = await body(req, conciergeRequestSchema);
    const reply = await runConcierge(input);
    await q(`insert into analytics_events (event_type, locale) values ('concierge_message', $1)`, [input.locale]).catch(() => undefined);
    return ok(reply);
  },
  { rate: { bucket: "concierge", limit: 20, windowSeconds: 600 }, sameOrigin: true },
);
