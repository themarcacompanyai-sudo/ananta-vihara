import { hmacSha256Hex, safeEqual } from "@/server/crypto";
import { integrations, whatsappAppSecret, whatsappVerifyToken } from "@/server/env";
import { handleWhatsApp, type WaPayload } from "@/server/services/whatsapp";

/** Meta checks the address once with the verify token from Admin → WhatsApp. */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const want = whatsappVerifyToken();
  const ok = Boolean(want) && p.get("hub.mode") === "subscribe" && safeEqual(p.get("hub.verify_token") ?? "", want!);
  return ok ? new Response(p.get("hub.challenge") ?? "", { headers: { "content-type": "text/plain" } }) : new Response("forbidden", { status: 403 });
}

/** Guests' messages, delivery reports and template decisions, signed with the app secret. */
export async function POST(req: Request) {
  if (!integrations.whatsappWebhook()) return new Response("not configured", { status: 503 });
  const raw = await req.text();
  if (!safeEqual(req.headers.get("x-hub-signature-256") ?? "", `sha256=${hmacSha256Hex(whatsappAppSecret()!, raw)}`)) return new Response("bad signature", { status: 401 });
  let body: WaPayload;
  try { body = JSON.parse(raw) as WaPayload; } catch { return new Response("bad request", { status: 400 }); }
  try {
    return Response.json({ received: await handleWhatsApp(body) });
  } catch (e) {
    console.error("[whatsapp] report not saved:", e instanceof Error ? e.message : e);
    return new Response("retry", { status: 500 }); // Meta sends it again.
  }
}
