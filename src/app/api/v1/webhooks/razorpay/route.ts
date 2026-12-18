import { handleRazorpayWebhook } from "@/server/services/payments";

/** Razorpay webhook. Signature is verified over the raw body; processing is idempotent per event id. */
export async function POST(req: Request) {
  const raw = await req.text();
  const res = await handleRazorpayWebhook(raw, req.headers.get("x-razorpay-signature"), req.headers.get("x-razorpay-event-id"));
  return new Response(res.body, { status: res.status });
}
