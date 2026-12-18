import { z } from "zod";
import { body, ok, route } from "@/server/http";
import { createCheckoutOrder } from "@/server/services/payments";
import { q } from "@/server/db";

const schema = z.object({ reference: z.string().min(4).max(20), token: z.string().min(10).max(200) });

export const POST = route(
  async (req) => {
    const { reference, token } = await body(req, schema);
    const order = await createCheckoutOrder(reference, token);
    await q(`insert into analytics_events (event_type, path) values ('checkout_started', '/book')`).catch(() => undefined);
    return ok(order);
  },
  { rate: { bucket: "pay-order", limit: 15, windowSeconds: 600 }, sameOrigin: true },
);
