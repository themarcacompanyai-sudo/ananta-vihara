"use client";

import { useState } from "react";
import { Check, Copy, Download, Loader2, Send, Share2 } from "lucide-react";
import type { Dictionary, Locale } from "@/lib/i18n";
import { localePath, t } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import { ARRIVALS } from "@/lib/domain/trip";
import type { Plan } from "@/server/services/planner";
import { JCOPY } from "@/components/journey/copy";
import { GuestFields, useGuest } from "@/components/trip/guest-details";
import { guestProblem, type PlanGuest } from "@/lib/domain/plan-guest";
import { planMessage } from "@/lib/journey-message";
import { waDigits } from "@/lib/whatsapp-request";
import { ItineraryView } from "./ItineraryView";

interface TempleOpt {
  slug: string;
  name: string;
  town: string;
  distanceLabel: string;
  located: boolean;
}

interface PlanForm {
  start: string;
  travelDate: string;
  startTime: string;
  travellers: number;
  hours: number;
  mode: "driving" | "two_wheeler" | "walking";
  order: "optimised" | "as_selected";
  lunch: boolean;
  returnToStart: boolean;
}
function payloadOf(form: PlanForm, temples: string[]) {
  return { ...form, temples };
}

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const issue = json?.error?.details?.issues?.[0]?.message;
    throw new Error(issue ?? json?.error?.message ?? "Request failed");
  }
  return json.data as T;
}

export function JourneyPlanner({
  locale,
  dict,
  booking,
  temples,
  circuits,
  initialTemples,
  propertyName,
  whatsapp,
}: {
  locale: Locale;
  dict: Dictionary["planner"];
  booking: Dictionary["booking"];
  temples: TempleOpt[];
  circuits: { slug: string; name: string; temples: string[] }[];
  initialTemples: string[];
  propertyName: string;
  whatsapp: string;
}) {
  const P = dict;
  const J = JCOPY[locale];
  const guest = useGuest();
  const [bad, setBad] = useState<keyof PlanGuest | null>(null);
  /** Who the plan on screen was made for, and its number in the Plans log. */
  const [made, setMade] = useState<{ guest: PlanGuest; id: string; code: string } | null>(null);
  const [form, setForm] = useState<PlanForm>({
    start: "property",
    travelDate: "",
    startTime: "07:00",
    travellers: 2,
    hours: 8,
    mode: "driving",
    order: "optimised",
    lunch: true,
    returnToStart: true,
  });
  const [selected, setSelected] = useState<string[]>(initialTemples);
  const [plan, setPlan] = useState<Plan | null>(null);
  // The inputs that produced the plan on screen; saving re-runs exactly these.
  const [planInput, setPlanInput] = useState<ReturnType<typeof payloadOf> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [enq, setEnq] = useState({ name: "", phone: "", email: "", message: "", website: "" });
  const [enqState, setEnqState] = useState<"idle" | "sending" | "sent">("idle");

  const payload = () => payloadOf(form, selected);
  const toggle = (slug: string) => {
    setSelected((s) => (s.includes(slug) ? s.filter((x) => x !== slug) : s.length >= 12 ? s : [...s, slug]));
    setToken(null);
  };

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    const wrong = guestProblem(guest);
    setBad(wrong);
    if (wrong) {
      setError(J.bad[wrong]);
      document.getElementById(`own-${wrong}`)?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    setToken(null);
    setEnqState("idle");
    try {
      const input = payload();
      const { log, ...result } = await post<Plan & { log: { id: string; code: string } }>("/api/v1/planner", { ...input, guest, locale, planId: made?.id });
      setPlan(result);
      setMade({ guest, ...log });
      setEnq((q) => ({ ...q, ...guest }));
      setPlanInput(input);
      requestAnimationFrame(() => document.getElementById("plan-result")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function save(): Promise<string | null> {
    if (token) return token;
    if (!planInput) return null;
    try {
      const r = await post<{ token: string }>("/api/v1/itineraries", planInput);
      setToken(r.token);
      return r.token;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return null;
    }
  }

  const shareUrl = token ? `${window.location.origin}${localePath(locale, `/journey-planner/i/${token}`)}` : "";

  const waText = () =>
    made && plan
      ? planMessage({ locale, guest: made.guest, code: made.code, people: planInput?.travellers ?? 1, days: [{ date: planInput?.travelDate || null, temples: plan.stops.filter((s) => s.kind === "temple").map((s) => (locale === "ta" && s.label_ta) || s.label) }], url: shareUrl || undefined })
      : "";

  return (
    <div>
      <form onSubmit={generate} className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        <fieldset className="min-w-0 lg:col-span-7">
          <legend className="eyebrow mb-4">{P.choose}</legend>
          {circuits.length > 0 && (
            <div className="mb-5 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-stone">{P.circuit}:</span>
              {circuits.map((c) => (
                <button
                  key={c.slug}
                  type="button"
                  onClick={() => {
                    setSelected(c.temples.slice(0, 12));
                    setForm((f) => ({ ...f, order: "as_selected" }));
                  }}
                  className="border border-gold px-3 py-1.5 text-xs tracking-[0.12em] uppercase hover:bg-gold/15"
                >
                  {c.name}
                </button>
              ))}
              {selected.length > 0 && (
                <button type="button" onClick={() => setSelected([])} className="px-2 text-xs text-stone underline">
                  {P.clear}
                </button>
              )}
            </div>
          )}
          <p className="mb-3 text-sm text-stone">{t(P.selected, { n: selected.length })}</p>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {temples.map((tp) => {
              const on = selected.includes(tp.slug);
              const pos = selected.indexOf(tp.slug) + 1;
              return (
                <li key={tp.slug}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(tp.slug)}
                    className={cn("flex w-full items-center gap-3 border px-4 py-3 text-left transition-colors", on ? "border-forest bg-forest text-ivory" : "border-mist bg-white hover:border-gold")}
                  >
                    <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[0.7rem]", on ? "border-gold bg-gold text-forest-deep" : "border-mist")}>{on ? (form.order === "as_selected" ? pos : <Check size={12} />) : ""}</span>
                    <span className="min-w-0">
                      <span className="block break-words font-display text-lg leading-tight">{tp.name}</span>
                      <span className={cn("block break-words text-xs", on ? "text-ivory/70" : "text-stone")}>
                        {tp.town} · {tp.distanceLabel}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </fieldset>

        <div className="min-w-0 space-y-5 bg-white p-5 sm:p-7 shadow-soft lg:col-span-5 lg:self-start">
          <GuestFields id="own" locale={locale} look="site" bad={bad} onEdit={() => { if (bad) { setBad(null); setError(null); } }} />
          <label className="block">
            <span className="field-label">{P.start}</span>
            <select className="field" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })}>
              <option value="property">{propertyName}</option>
              <optgroup label={P.startArrivals}>
                {Object.entries(ARRIVALS).map(([name, a]) => (
                  <option key={name} value={name}>
                    {locale === "ta" ? a.ta : name}
                  </option>
                ))}
              </optgroup>
              <optgroup label={P.startTemples}>
                {temples.filter((x) => x.located).map((x) => (
                  <option key={x.slug} value={x.slug}>
                    {x.name}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
          <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">
            <label className="block">
              <span className="field-label">{P.date}</span>
              <input type="date" className="field" value={form.travelDate} onChange={(e) => setForm({ ...form, travelDate: e.target.value })} />
            </label>
            <label className="block">
              <span className="field-label">{P.startTime}</span>
              <input type="time" className="field" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} required />
            </label>
            <label className="block">
              <span className="field-label">{P.travellers}</span>
              <input type="number" min={1} max={30} className="field" value={form.travellers} onChange={(e) => setForm({ ...form, travellers: Number(e.target.value) })} />
            </label>
            <label className="block">
              <span className="field-label">{P.hours}</span>
              <input type="number" min={1} max={16} step={0.5} className="field" value={form.hours} onChange={(e) => setForm({ ...form, hours: Number(e.target.value) })} />
            </label>
          </div>
          <label className="block">
            <span className="field-label">{P.mode}</span>
            <select className="field" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value as typeof form.mode })}>
              {(["driving", "two_wheeler", "walking"] as const).map((m) => (
                <option key={m} value={m}>
                  {P.modes[m]}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="field-label">{P.order}</span>
            <select className="field" value={form.order} onChange={(e) => setForm({ ...form, order: e.target.value as typeof form.order })}>
              <option value="optimised">{P.orderOptimised}</option>
              <option value="as_selected">{P.orderSelected}</option>
            </select>
          </label>
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-[#123b32]" checked={form.lunch} onChange={(e) => setForm({ ...form, lunch: e.target.checked })} />
            {P.includeLunch}
          </label>
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-[#123b32]" checked={form.returnToStart} onChange={(e) => setForm({ ...form, returnToStart: e.target.checked })} />
            {P.returnTrip}
          </label>
          <button type="submit" className="btn btn-gold w-full" disabled={busy || selected.length === 0}>
            {busy && <Loader2 size={16} className="animate-spin" />} {P.generate}
          </button>
          {error && (
            <p role="alert" className="text-sm text-red-800">
              {error}
            </p>
          )}
        </div>
      </form>

      {plan && (
        <section id="plan-result" className="mt-20 scroll-mt-24" aria-live="polite">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="eyebrow">{P.estimated}</p>
              <h2 className="display-md mt-2">{P.result}</h2>
              {made && <p className="mt-3 break-words text-sm"><strong>{J.madeFor}: {made.guest.name}</strong> · {made.guest.phone} · {made.guest.email} · {J.planNo} {made.code}</p>}
            </div>
            <div className="flex flex-wrap gap-3">
              {whatsapp && made && (
                <a className="btn btn-gold" href={`https://wa.me/${waDigits(whatsapp)}?text=${encodeURIComponent(waText())}`} target="_blank" rel="noopener noreferrer" title={J.waNote}>
                  <Send size={14} /> {J.wa}
                </a>
              )}
              <button type="button" className="btn btn-forest" onClick={save}>
                <Share2 size={14} /> {P.save}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={async () => {
                  const tk = await save();
                  if (tk) {
                    const link = document.createElement("a");
                    link.href = `/api/v1/itineraries/${encodeURIComponent(tk)}/pdf`;
                    link.download = "ananta-vihara-itinerary.pdf";
                    link.click();
                  }
                }}
              >
                <Download size={14} /> {P.download}
              </button>
            </div>
          </div>
          {token && (
            <div className="mb-10 flex flex-wrap items-center gap-3 bg-cream p-5 text-sm">
              <span>{P.shareReady}</span>
              <code className="max-w-full truncate bg-white px-3 py-1.5">{shareUrl}</code>
              <button
                type="button"
                className="inline-flex items-center gap-2 text-forest underline"
                onClick={async () => {
                  await navigator.clipboard.writeText(shareUrl);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
              >
                <Copy size={14} /> {copied ? P.copied : P.copy}
              </button>
            </div>
          )}

          <ItineraryView plan={plan} locale={locale} dict={P} templeBase={localePath(locale, "/temples")} />

          <div className="mt-16 bg-forest p-8 text-ivory md:p-10">
            <h3 className="font-display text-3xl !text-ivory">{P.enquire}</h3>
            <p className="mt-2 text-sm text-ivory/70">{P.enquiryIntro}</p>
            {enqState === "sent" ? (
              <p role="status" className="mt-6 text-gold">
                {P.enquirySent}
              </p>
            ) : (
              <form
                className="mt-6 grid gap-4 md:grid-cols-3"
                onSubmit={async (e) => {
                  e.preventDefault();
                  setEnqState("sending");
                  setError(null);
                  try {
                    const tk = await save();
                    if (!tk) throw new Error("Could not save the itinerary");
                    await post("/api/v1/contact", {
                      kind: "itinerary",
                      itineraryToken: tk,
                      name: enq.name,
                      phone: enq.phone,
                      email: enq.email,
                      message: enq.message,
                      guests: planInput?.travellers,
                      checkIn: planInput?.travelDate || undefined,
                      website: enq.website,
                    });
                    setEnqState("sent");
                  } catch (err) {
                    setError(err instanceof Error ? err.message : String(err));
                    setEnqState("idle");
                  }
                }}
              >
                <input className="field !bg-forest-deep/40 !text-ivory" placeholder={booking.fullName} required value={enq.name} onChange={(e) => setEnq({ ...enq, name: e.target.value })} autoComplete="name" />
                <input className="field !bg-forest-deep/40 !text-ivory" placeholder={booking.phone} type="tel" value={enq.phone} onChange={(e) => setEnq({ ...enq, phone: e.target.value })} autoComplete="tel" />
                <input className="field !bg-forest-deep/40 !text-ivory" placeholder={booking.email} type="email" value={enq.email} onChange={(e) => setEnq({ ...enq, email: e.target.value })} autoComplete="email" />
                <textarea className="field !bg-forest-deep/40 !text-ivory md:col-span-3" placeholder={booking.specialRequests} value={enq.message} onChange={(e) => setEnq({ ...enq, message: e.target.value })} />
                <input tabIndex={-1} aria-hidden className="hidden" value={enq.website} onChange={(e) => setEnq({ ...enq, website: e.target.value })} autoComplete="off" />
                <button type="submit" className="btn btn-gold md:col-span-1" disabled={enqState === "sending" || (!enq.phone && !enq.email)}>
                  {enqState === "sending" ? <Loader2 size={16} className="animate-spin" /> : <Send size={14} />} {P.enquire}
                </button>
                {error && (
                  <p role="alert" className="text-sm text-red-300 md:col-span-3">
                    {error}
                  </p>
                )}
              </form>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
