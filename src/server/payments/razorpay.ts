import { env, integrations } from "../env";
import { hmacSha256Hex, safeEqual } from "../crypto";
import { notConfigured } from "../errors";

const API = "https://api.razorpay.com/v1";

function auth(): string {
  if (!integrations.razorpay()) throw notConfigured("Online payment (Razorpay)");
  return "Basic " + Buffer.from(`${env().RAZORPAY_KEY_ID}:${env().RAZORPAY_KEY_SECRET}`).toString("base64");
}

async function call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: auth(), "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: { description?: string; code?: string } };
  if (!res.ok) {
    throw new Error(`Razorpay ${method} ${path} failed (${res.status}): ${json.error?.description ?? "unknown error"}`);
  }
  return json;
}

export interface RazorpayOrder {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
}

export interface RazorpayPayment {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: "created" | "authorized" | "captured" | "refunded" | "failed";
  method: string;
  captured: boolean;
  error_description?: string | null;
}

export interface RazorpayRefund {
  id: string;
  payment_id: string;
  amount: number;
  status: "pending" | "processed" | "failed";
}

export const razorpay = {
  createOrder: (amountPaise: number, receipt: string, notes: Record<string, string>) =>
    call<RazorpayOrder>("POST", "/orders", { amount: amountPaise, currency: "INR", receipt, notes, payment_capture: 1 }),
  fetchPayment: (paymentId: string) => call<RazorpayPayment>("GET", `/payments/${encodeURIComponent(paymentId)}`),
  capture: (paymentId: string, amountPaise: number) =>
    call<RazorpayPayment>("POST", `/payments/${encodeURIComponent(paymentId)}/capture`, { amount: amountPaise, currency: "INR" }),
  refund: (paymentId: string, amountPaise: number, notes: Record<string, string>) =>
    call<RazorpayRefund>("POST", `/payments/${encodeURIComponent(paymentId)}/refund`, { amount: amountPaise, notes, speed: "normal" }),
};

/** Checkout signature: HMAC_SHA256(order_id + "|" + payment_id, key_secret). */
export function verifyCheckoutSignature(orderId: string, paymentId: string, signature: string, secret = env().RAZORPAY_KEY_SECRET): boolean {
  if (!secret) throw notConfigured("Online payment (Razorpay)");
  return safeEqual(hmacSha256Hex(secret, `${orderId}|${paymentId}`), signature);
}

/** Webhook signature: HMAC_SHA256(raw_body, webhook_secret). */
export function verifyWebhookSignature(rawBody: string, signature: string, secret = env().RAZORPAY_WEBHOOK_SECRET): boolean {
  if (!secret) throw notConfigured("Razorpay webhooks");
  return safeEqual(hmacSha256Hex(secret, rawBody), signature);
}
