"use client";

/**
 * Opens Razorpay Checkout for a held booking. The order is created server-side
 * and the result is verified server-side; nothing here decides that a payment
 * succeeded.
 */

type RazorpayCtor = new (opts: Record<string, unknown>) => { open(): void; on(ev: string, cb: (r: unknown) => void): void };
declare global {
  interface Window {
    Razorpay?: RazorpayCtor;
  }
}

export class CheckoutError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

async function api<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new CheckoutError(json?.error?.code ?? "error", json?.error?.message ?? "Request failed");
  return json.data as T;
}

function loadScript(): Promise<RazorpayCtor> {
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.async = true;
    s.onload = () => (window.Razorpay ? resolve(window.Razorpay) : reject(new CheckoutError("script", "Payment window failed to load")));
    s.onerror = () => reject(new CheckoutError("script", "Payment window failed to load"));
    document.body.appendChild(s);
  });
}

export type CheckoutOutcome = "paid" | "dismissed" | "failed";

export async function startCheckout(opts: { reference: string; token: string; description: string; locale: "en" | "ta" }): Promise<CheckoutOutcome> {
  const order = await api<{ keyId: string; orderId: string; amountPaise: number; currency: string; prefill: { name: string; email: string | null; contact: string | null } }>(
    "/api/v1/payments/create-order",
    { reference: opts.reference, token: opts.token },
  );
  const Razorpay = await loadScript();
  return new Promise<CheckoutOutcome>((resolve, reject) => {
    let failed = false;
    const rz = new Razorpay({
      key: order.keyId,
      order_id: order.orderId,
      amount: order.amountPaise,
      currency: order.currency,
      name: "Ananta Vihara",
      description: opts.description,
      image: "/images/brand/monogram-gold.png",
      prefill: { name: order.prefill.name, email: order.prefill.email ?? undefined, contact: order.prefill.contact ?? undefined },
      notes: { booking_reference: opts.reference },
      theme: { color: "#123B32" },
      modal: { ondismiss: () => resolve(failed ? "failed" : "dismissed"), confirm_close: true },
      handler: async (r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
        try {
          const v = await api<{ outcome: string }>("/api/v1/payments/verify", r);
          resolve(v.outcome === "needs_refund" ? "failed" : "paid");
        } catch (e) {
          reject(e);
        }
      },
    });
    rz.on("payment.failed", () => {
      failed = true;
    });
    rz.open();
  });
}
