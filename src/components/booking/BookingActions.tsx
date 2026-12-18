"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2, Lock } from "lucide-react";
import type { Dictionary, Locale } from "@/lib/i18n";
import { t } from "@/lib/i18n";
import { formatINR } from "@/lib/money";
import { CheckoutError, startCheckout } from "./checkout";

type B = Dictionary["booking"];

export function PayNow({ reference, token, amountPaise, locale, dict }: { reference: string; token: string; amountPaise: number; locale: Locale; dict: B }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <button
        type="button"
        className="btn btn-gold"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            const r = await startCheckout({ reference, token, description: reference, locale });
            if (r === "failed") setError(dict.paymentFailed);
            router.refresh();
          } catch (e) {
            setError(e instanceof CheckoutError && e.code === "payments_not_configured" ? dict.payNotConfigured : e instanceof Error ? e.message : String(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? <Loader2 size={16} className="animate-spin" /> : <Lock size={14} />} {t(dict.payButton, { amount: formatINR(amountPaise, locale) })}
      </button>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-800">
          {error}
        </p>
      )}
      <p className="mt-3 text-xs text-stone">{dict.secureNote}</p>
    </div>
  );
}

export function CancelBooking({ reference, token, locale, dict }: { reference: string; token: string; locale: Locale; dict: B }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  if (done)
    return (
      <p role="status" className="border-l-2 border-gold bg-cream px-4 py-3 text-sm">
        {dict.cancelDone} {msg}
      </p>
    );
  if (!open)
    return (
      <button type="button" className="btn btn-ghost" onClick={() => setOpen(true)}>
        {dict.cancelRequest}
      </button>
    );
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMsg(null);
        const res = await fetch(`/api/v1/bookings/${encodeURIComponent(reference)}/cancel`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ token, reason }),
        });
        const json = await res.json().catch(() => ({}));
        setBusy(false);
        if (!res.ok) return setMsg(json?.error?.message ?? "Error");
        setMsg(json.data.refundablePaise > 0 ? t(dict.refundDue, { amount: formatINR(json.data.refundablePaise, locale) }) : json.data.withinFreeWindow ? "" : dict.noRefund);
        setDone(true);
      }}
    >
      <label className="block">
        <span className="field-label">{dict.cancelReason}</span>
        <textarea className="field min-h-20" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      <div className="flex gap-3">
        <button type="submit" className="btn btn-forest" disabled={busy}>
          {busy && <Loader2 size={16} className="animate-spin" />} {dict.cancelConfirm}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)} disabled={busy}>
          {dict.back}
        </button>
      </div>
      {msg && <p role="status" className="text-sm">{msg}</p>}
    </form>
  );
}
