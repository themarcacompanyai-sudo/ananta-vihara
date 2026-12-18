"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Bookmark, BookmarkCheck, Loader2, LogOut } from "lucide-react";
import type { Dictionary, Locale } from "@/lib/i18n";
import { localePath } from "@/lib/i18n";

type A = Dictionary["account"];

async function post<T = unknown>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error?.details?.issues?.[0]?.message ?? json?.error?.message ?? "Error");
  return json.data as T;
}

function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

const Err = ({ e }: { e: string | null }) =>
  e ? (
    <p role="alert" className="text-sm text-red-800">
      {e}
    </p>
  ) : null;

export function SignInForm({ dict, devMode, next }: { dict: A; devMode: boolean; next?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const a = useAction();
  if (sent) return <p role="status" className="bg-cream px-4 py-3">{dict.linkSent}</p>;
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        a.run(async () => {
          const r = await post<{ mode: string; redirect?: string }>("/api/v1/auth/sign-in", { email, next });
          if (r.mode === "dev") {
            router.push(r.redirect ?? "/account");
            router.refresh();
          } else setSent(true);
        });
      }}
    >
      <label className="block">
        <span className="field-label">Email</span>
        <input className="field" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <button type="submit" className="btn btn-forest" disabled={a.busy}>
        {a.busy && <Loader2 size={16} className="animate-spin" />} {dict.sendLink}
      </button>
      {devMode && <p className="text-xs text-stone">{dict.devNote}</p>}
      <Err e={a.error} />
    </form>
  );
}

export function BookingLookup({ dict, locale }: { dict: A; locale: Locale }) {
  const router = useRouter();
  const [v, setV] = useState({ reference: "", email: "", code: "" });
  const [step, setStep] = useState<"request" | "verify">("request");
  const a = useAction();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        a.run(async () => {
          if (step === "request") {
            await post("/api/v1/bookings/lookup", { reference: v.reference, email: v.email });
            setStep("verify");
          } else {
            const r = await post<{ reference: string; token: string }>("/api/v1/bookings/lookup/verify", v);
            router.push(`${localePath(locale, `/booking/${r.reference}`)}?token=${encodeURIComponent(r.token)}`);
          }
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="field-label">{dict.bookingRef.replace(/\s*\(.*\)/, "")}</span>
          <input className="field uppercase" required placeholder="AV-XXXXXX" value={v.reference} onChange={(e) => setV({ ...v, reference: e.target.value })} disabled={step === "verify"} />
        </label>
        <label className="block">
          <span className="field-label">Email</span>
          <input className="field" type="email" required autoComplete="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} disabled={step === "verify"} />
        </label>
      </div>
      {step === "verify" && (
        <>
          <p role="status" className="text-sm text-stone">{dict.codeSent}</p>
          <label className="block max-w-56">
            <span className="field-label">{dict.code}</span>
            <input className="field tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={v.code} onChange={(e) => setV({ ...v, code: e.target.value.replace(/\D/g, "") })} />
          </label>
        </>
      )}
      <button type="submit" className="btn btn-ghost" disabled={a.busy}>
        {a.busy && <Loader2 size={16} className="animate-spin" />} {step === "request" ? dict.sendCode : dict.verify}
      </button>
      <Err e={a.error} />
    </form>
  );
}

export function ProfileForm({ dict, initial }: { dict: A; initial: { fullName: string; phone: string; preferredLanguage: "en" | "ta" } }) {
  const [v, setV] = useState(initial);
  const [saved, setSaved] = useState(false);
  const a = useAction();
  return (
    <form
      className="grid gap-4 sm:grid-cols-3"
      onSubmit={(e) => {
        e.preventDefault();
        setSaved(false);
        a.run(async () => {
          await post("/api/v1/account/profile", v);
          setSaved(true);
        });
      }}
    >
      <label className="block">
        <span className="field-label">{dict.fullName}</span>
        <input className="field" value={v.fullName} onChange={(e) => setV({ ...v, fullName: e.target.value })} autoComplete="name" />
      </label>
      <label className="block">
        <span className="field-label">{dict.phone}</span>
        <input className="field" type="tel" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} autoComplete="tel" />
      </label>
      <label className="block">
        <span className="field-label">{dict.preferredLanguage}</span>
        <select className="field" value={v.preferredLanguage} onChange={(e) => setV({ ...v, preferredLanguage: e.target.value as "en" | "ta" })}>
          <option value="en">English</option>
          <option value="ta">தமிழ்</option>
        </select>
      </label>
      <div className="flex items-center gap-4 sm:col-span-3">
        <button type="submit" className="btn btn-forest" disabled={a.busy}>
          {dict.save}
        </button>
        {saved && <span className="text-sm text-emerald">{dict.saved}</span>}
        <Err e={a.error} />
      </div>
    </form>
  );
}

export function SupportForm({ dict, references }: { dict: A; references: string[] }) {
  const router = useRouter();
  const [v, setV] = useState({ kind: "general", bookingReference: "", subject: "", message: "" });
  const a = useAction();
  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        a.run(async () => {
          await post("/api/v1/account/support", v);
          setV({ kind: "general", bookingReference: "", subject: "", message: "" });
          router.refresh();
        });
      }}
    >
      <label className="block">
        <span className="field-label">{dict.subject}</span>
        <input className="field" required minLength={3} value={v.subject} onChange={(e) => setV({ ...v, subject: e.target.value })} />
      </label>
      <div className="grid grid-cols-2 gap-4">
        <label className="block">
          <span className="field-label">&nbsp;</span>
          <select className="field" value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value })}>
            {Object.entries(dict.kinds).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="field-label">{dict.bookingRef}</span>
          <select className="field" value={v.bookingReference} onChange={(e) => setV({ ...v, bookingReference: e.target.value })}>
            <option value="">—</option>
            {references.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="block sm:col-span-2">
        <span className="field-label">{dict.message}</span>
        <textarea className="field min-h-28" required minLength={5} value={v.message} onChange={(e) => setV({ ...v, message: e.target.value })} />
      </label>
      <div className="sm:col-span-2">
        <button type="submit" className="btn btn-forest" disabled={a.busy}>
          {dict.send}
        </button>
        <Err e={a.error} />
      </div>
    </form>
  );
}

export function SignOutButton({ label, locale }: { label: string; locale: Locale }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="inline-flex items-center gap-2 text-sm text-ivory/70 hover:text-ivory"
      onClick={async () => {
        await post("/api/v1/auth/sign-out", {});
        router.push(localePath(locale, "/account"));
        router.refresh();
      }}
    >
      <LogOut size={14} /> {label}
    </button>
  );
}

export function SaveTempleButton({ slug, initial, signedIn, labels, locale }: { slug: string; initial: boolean; signedIn: boolean; labels: { save: string; saved: string; signIn: string }; locale: Locale }) {
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const a = useAction();
  if (!signedIn)
    return (
      <button type="button" className="btn btn-ghost-light" onClick={() => router.push(`${localePath(locale, "/account")}?next=${encodeURIComponent(window.location.pathname)}`)} title={labels.signIn}>
        <Bookmark size={14} /> {labels.save}
      </button>
    );
  return (
    <button
      type="button"
      className="btn btn-ghost-light"
      aria-pressed={saved}
      disabled={a.busy}
      onClick={() =>
        a.run(async () => {
          await post("/api/v1/account/saved-temples", { slug, saved: !saved });
          setSaved(!saved);
        })
      }
    >
      {saved ? <BookmarkCheck size={14} /> : <Bookmark size={14} />} {saved ? labels.saved : labels.save}
    </button>
  );
}
