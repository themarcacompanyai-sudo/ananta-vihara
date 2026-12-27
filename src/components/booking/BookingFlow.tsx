"use client";
import { savedAdClick } from "@/components/site/ad-click";
import {track} from "@/components/site/PageViewTracker";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Check, Loader2, Lock, MessageCircle, Users } from "lucide-react";
import type { Dictionary, Locale } from "@/lib/i18n";
import { localePath, t } from "@/lib/i18n";
import { formatINR } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/cn";
import type { Quote } from "@/lib/domain/pricing";
import { SearchWidget } from "./SearchWidget";
import { CheckoutError, startCheckout } from "./checkout";
import { prepareWhatsApp } from "./whatsapp-tab";
import { stayRequestMessage } from "@/lib/whatsapp-request";
import { useCopy } from "@/components/av/CopyProvider";
import { fill, waLink } from "@/components/av/copy";

interface Result {
  room: { slug: string; name_en: string; name_ta: string; max_occupancy: number; image: string | null };
  available: boolean;
  reason: string | null;
  quote: Quote | null;
}
interface Stay {
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  room: string;
}

type Step = "select" | "details" | "review";

export function BookingFlow({
  locale,
  dict,
  rooms,
  initial,
  holdMinutes,
  policies,
  paymentsReady,
  whatsapp,
  whatsappLabel,
}: {
  locale: Locale;
  dict: Pick<Dictionary, "booking" | "search" | "common" | "rooms">;
  rooms: { slug: string; name: string }[];
  initial: Stay | null;
  holdMinutes: number;
  policies: string[];
  paymentsReady: boolean;
  whatsapp: string;
  whatsappLabel: string;
}) {
  const b = dict.booking;
  const c = useCopy(locale).bk;
  // Without online payment the request goes to the property's WhatsApp.
  const viaWhatsApp = !paymentsReady && Boolean(whatsapp);
  const router = useRouter();
  const [stay, setStay] = useState<Stay | null>(initial);
  const [results, setResults] = useState<Result[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Result | null>(null);
  const [step, setStep] = useState<Step>("select");
  const [guest, setGuest] = useState({ fullName: "", email: "", phone: "", city: "", specialRequests: "" });
  const [accept, setAccept] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [created, setCreated] = useState<{ reference: string; token: string } | null>(null);

  const name = (r: Result["room"]) => (locale === "ta" && r.name_ta ? r.name_ta : r.name_en);

  const search = useCallback(
    async (s: Stay) => {
      setStay(s);
      setLoading(true);
      setError(null);
      setSelected(null);
      setStep("select");
      setCreated(null);
      try {
        const qs = new URLSearchParams({ checkIn: s.checkIn, checkOut: s.checkOut, adults: String(s.adults), children: String(s.children) });
        const res = await fetch(`/api/v1/availability?${qs}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error?.message ?? dict.common.error);
        const list = json.data.results as Result[];
        // A preferred room goes first, but every room shows its real state.
        list.sort((a, c) => Number(c.room.slug === s.room) - Number(a.room.slug === s.room) || Number(c.available) - Number(a.available));
        setResults(list);
        const url = new URL(window.location.href);
        Object.entries({ ...s, adults: String(s.adults), children: String(s.children) }).forEach(([k, v]) => (v ? url.searchParams.set(k, String(v)) : url.searchParams.delete(k)));
        window.history.replaceState(null, "", url);
      } catch (e) {
        setError(e instanceof Error ? e.message : dict.common.error);
        setResults(null);
      } finally {
        setLoading(false);
      }
    },
    [dict.common.error],
  );

  useEffect(() => {
    if (!initial) return;
    const frame = requestAnimationFrame(() => void search(initial));
    return () => cancelAnimationFrame(frame);
  }, [initial, search]);

  async function createBooking(): Promise<{ reference: string; token: string; status: string; paymentMode: string; amountDueNowPaise: number; totalPaise: number }> {
    const res = await fetch("/api/v1/bookings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        roomSlug: selected!.room.slug,
        checkIn: stay!.checkIn,
        checkOut: stay!.checkOut,
        adults: stay!.adults,
        children: stay!.children,
        guest: { fullName: guest.fullName, email: guest.email, phone: guest.phone, city: guest.city, preferredLanguage: locale },
        specialRequests: guest.specialRequests,
        acceptPolicies: accept,
        ad: savedAdClick(),
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const issues = json?.error?.details?.issues as { message: string }[] | undefined;
      throw new Error(issues?.[0]?.message ?? json?.error?.message ?? dict.common.error);
    }
    return json.data;
  }

  async function submit() {
    if (!selected || !stay) return;
    const wa = viaWhatsApp ? prepareWhatsApp(c.waOpening) : null;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      let ref = created;
      let pending = true;
      let message = "";
      if (!ref) {
        const r = await createBooking();
        ref = { reference: r.reference, token: r.token };
        setCreated(ref); track("reservation");
        pending = r.status === "pending_payment" && r.amountDueNowPaise > 0;
        message = stayRequestMessage(
          c,
          {
            reference: r.reference,
            room: name(selected.room),
            checkIn: stay.checkIn,
            checkOut: stay.checkOut,
            guests: t(b.guestsSummary, { a: stay.adults, c: stay.children }),
            name: guest.fullName.trim(),
            phone: guest.phone.trim(),
            requests: guest.specialRequests,
            totalPaise: r.totalPaise,
          },
          locale,
        );
      }
      const manage = `${localePath(locale, `/booking/${ref.reference}`)}?token=${encodeURIComponent(ref.token)}`;
      if (wa) {
        // The booking page opens WhatsApp itself on a phone, or when the browser blocked the new tab.
        const here = window.matchMedia("(pointer: coarse)").matches;
        const sent = !here && message !== "" && wa.open(waLink(whatsapp, message));
        if (!sent) wa.cancel();
        return router.push(sent ? manage : `${manage}&send=1`);
      }
      if (!pending || !paymentsReady) return router.push(manage);
      try {
        const outcome = await startCheckout({ reference: ref.reference, token: ref.token, description: `${name(selected.room)} · ${ref.reference}`, locale });
        if (outcome === "paid") return router.push(manage);
        if (outcome === "failed") setError(b.paymentFailed);
      } catch (e) {
        if (e instanceof CheckoutError && e.code === "payments_not_configured") {
          // The hold stands; send the guest to their booking page with contact options.
          return router.push(manage);
        }
        throw e;
      }
    } catch (e) {
      wa?.cancel();
      setError(e instanceof Error ? e.message : dict.common.error);
    } finally {
      setBusy(false);
    }
  }

  const q = selected?.quote;
  const detailsValid = guest.fullName.trim().length > 1 && /\S+@\S+\.\S+/.test(guest.email) && /^\+?[0-9 ()-]{8,20}$/.test(guest.phone.trim());

  return (
    <div className="grid gap-12 lg:grid-cols-12">
      <div className="lg:col-span-8">
        <ol className="mb-10 flex flex-wrap gap-x-8 gap-y-2 text-xs tracking-[0.18em] uppercase">
          {[b.step1, b.step2, b.step3, b.step4].map((label, i) => {
            const idx = step === "select" ? (results ? 1 : 0) : step === "details" ? 2 : 3;
            return (
              <li key={label} className={cn("flex items-center gap-2", i <= idx ? "text-forest" : "text-stone/60")}>
                <span className={cn("grid h-6 w-6 place-items-center rounded-full border text-[0.65rem]", i < idx ? "border-forest bg-forest text-ivory" : i === idx ? "border-gold text-forest" : "border-mist")}>{i < idx ? <Check size={12} /> : i + 1}</span>
                {label}
              </li>
            );
          })}
        </ol>

        <SearchWidget
          locale={locale}
          dict={dict.search}
          rooms={rooms}
          variant="solid"
          defaults={initial ?? undefined}
          onSearch={(v) => search(v)}
        />

        {error && (
          <p role="alert" className="mt-6 border-l-2 border-red-700 bg-red-50 px-4 py-3 text-sm text-red-900">
            {error}
          </p>
        )}
        {notice && <p className="mt-6 border-l-2 border-gold bg-cream px-4 py-3 text-sm">{notice}</p>}

        <AnimatePresence mode="wait">
          {step === "select" && (
            <motion.section key="select" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-12" aria-live="polite" aria-busy={loading}>
              {loading && (
                <p className="flex items-center gap-3 text-stone">
                  <Loader2 className="animate-spin" size={18} /> {dict.search.searching}
                </p>
              )}
              {!loading && results && (
                <>
                  <h2 className="display-md">{b.availableRooms}</h2>
                  {results.every((r) => !r.available) && <p className="mt-4 text-stone">{b.nothingAvailable}</p>}
                  <div className="mt-8 space-y-6">
                    {results.map((r) => (
                      <article key={r.room.slug} className={cn("grid overflow-hidden bg-white shadow-soft sm:grid-cols-[220px_1fr]", !r.available && "opacity-60")}>
                        <div className="relative aspect-[4/3] sm:aspect-auto">
                          {r.room.image && <Image src={r.room.image} alt="" fill sizes="220px" className="object-cover" />}
                        </div>
                        <div className="flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-end">
                          <div>
                            <h3 className="font-display text-2xl">{name(r.room)}</h3>
                            <p className="mt-1 flex items-center gap-2 text-sm text-stone">
                              <Users size={14} /> {t(dict.rooms.guests, { n: r.room.max_occupancy })}
                            </p>
                            <p className={cn("mt-3 text-xs tracking-[0.18em] uppercase", r.available ? "text-emerald" : "text-stone")}>{r.available ? b.available : b.unavailable}</p>
                            {!r.available && r.reason && <p className="mt-1 text-sm text-stone">{r.reason}</p>}
                          </div>
                          {r.available && r.quote && (
                            <div className="text-right">
                              <p className="font-display text-3xl">{formatINR(r.quote.total_paise, locale)}</p>
                              <p className="text-xs text-stone">{t(b.perStay, { n: r.quote.nights === 1 ? b.night : t(b.nights, { n: r.quote.nights }) })}</p>
                              <button
                                type="button"
                                className="btn btn-forest mt-4"
                                onClick={() => {
                                  setSelected(r);
                                  setStep("details");
                                }}
                              >
                                {b.select}
                              </button>
                            </div>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                </>
              )}
            </motion.section>
          )}

          {step === "details" && selected && (
            <motion.form
              key="details"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mt-12"
              onSubmit={(e) => {
                e.preventDefault();
                if (detailsValid) setStep("review");
              }}
            >
              <button type="button" onClick={() => setStep("select")} className="mb-6 flex items-center gap-2 text-sm text-stone hover:text-forest">
                <ArrowLeft size={16} /> {b.back}
              </button>
              <h2 className="display-md">{b.step3}</h2>
              <div className="mt-8 grid gap-6 sm:grid-cols-2">
                {(
                  [
                    ["fullName", b.fullName, "text", "name", true],
                    ["email", b.email, "email", "email", true],
                    ["phone", b.phone, "tel", "tel", true],
                    ["city", b.city, "text", "address-level2", false],
                  ] as const
                ).map(([k, label, type, ac, req]) => (
                  <label key={k} className="block">
                    <span className="field-label">
                      {label}
                      {req && " *"}
                    </span>
                    <input className="field" type={type} autoComplete={ac} required={req} value={guest[k]} onChange={(e) => setGuest({ ...guest, [k]: e.target.value })} />
                  </label>
                ))}
                <label className="block sm:col-span-2">
                  <span className="field-label">{b.specialRequests}</span>
                  <textarea className="field min-h-28" maxLength={1000} value={guest.specialRequests} onChange={(e) => setGuest({ ...guest, specialRequests: e.target.value })} />
                </label>
              </div>
              <button type="submit" className="btn btn-forest mt-8" disabled={!detailsValid}>
                {b.continue}
              </button>
            </motion.form>
          )}

          {step === "review" && selected && q && (
            <motion.section key="review" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-12">
              <button type="button" onClick={() => setStep("details")} disabled={busy || !!created} className="mb-6 flex items-center gap-2 text-sm text-stone hover:text-forest disabled:opacity-40">
                <ArrowLeft size={16} /> {b.back}
              </button>
              <h2 className="display-md">{b.step4}</h2>
              <dl className="mt-8 grid gap-4 bg-white p-6 text-sm shadow-soft sm:grid-cols-2">
                <div>
                  <dt className="field-label">{b.fullName}</dt>
                  <dd>{guest.fullName}</dd>
                </div>
                <div>
                  <dt className="field-label">{b.email}</dt>
                  <dd>{guest.email}</dd>
                </div>
                <div>
                  <dt className="field-label">{b.phone}</dt>
                  <dd>{guest.phone}</dd>
                </div>
                {guest.specialRequests && (
                  <div className="sm:col-span-2">
                    <dt className="field-label">{b.specialRequests}</dt>
                    <dd className="whitespace-pre-line">{guest.specialRequests}</dd>
                  </div>
                )}
              </dl>
              <ul className="mt-8 space-y-2 text-sm text-charcoal/80">
                {policies.map((p) => (
                  <li key={p} className="flex gap-3">
                    <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-gold" />
                    {p}
                  </li>
                ))}
              </ul>
              <label className="mt-6 flex cursor-pointer items-start gap-3 text-sm">
                <input type="checkbox" className="mt-1 h-4 w-4 accent-[#123b32]" checked={accept} onChange={(e) => setAccept(e.target.checked)} disabled={!!created} />
                <span>{b.acceptPolicies}</span>
              </label>
              {q.payment_mode !== "pay_at_property" && q.due_now_paise > 0 && paymentsReady && <p className="mt-6 text-sm text-stone">{t(b.holdNotice, { min: holdMinutes })}</p>}
              {q.payment_mode !== "pay_at_property" && q.due_now_paise > 0 && !paymentsReady && !viaWhatsApp && <p className="mt-3 border-l-2 border-gold bg-cream px-4 py-3 text-sm">{b.payNotConfigured}</p>}
              {viaWhatsApp && <p className="mt-6 border-l-2 border-gold bg-cream px-4 py-3 text-sm">{fill(c.waNote, { n: whatsappLabel })}</p>}
              <button type="button" className="btn btn-gold mt-8 w-full sm:w-auto" disabled={!accept || busy} onClick={submit}>
                {busy ? (
                  <>
                    <Loader2 size={16} className="animate-spin" /> {b.processing}
                  </>
                ) : viaWhatsApp ? (
                  <>
                    <MessageCircle size={16} /> {c.waSend}
                  </>
                ) : q.payment_mode === "pay_at_property" || q.due_now_paise === 0 || !paymentsReady ? (
                  b.requestButton
                ) : (
                  <>
                    <Lock size={14} /> {t(b.payButton, { amount: formatINR(q.due_now_paise, locale) })}
                  </>
                )}
              </button>
              {q.payment_mode !== "pay_at_property" && paymentsReady && <p className="mt-4 text-xs text-stone">{b.secureNote}</p>}
            </motion.section>
          )}
        </AnimatePresence>
      </div>

      <aside className="lg:col-span-4">
        <div className="sticky top-24 bg-forest p-7 text-ivory">
          <p className="eyebrow !text-gold">{b.stayDetails}</p>
          {stay ? (
            <>
              <p className="mt-4 font-display text-2xl">{selected ? name(selected.room) : "—"}</p>
              <p className="mt-2 text-sm text-ivory/70">
                {formatDate(stay.checkIn, locale)} → {formatDate(stay.checkOut, locale)}
              </p>
              <p className="text-sm text-ivory/70">{t(b.guestsSummary, { a: stay.adults, c: stay.children })}</p>
            </>
          ) : (
            <p className="mt-4 text-sm text-ivory/60">{b.step1}</p>
          )}
          {q && (
            <div className="mt-6 border-t border-ivory/15 pt-6 text-sm">
              <p className="field-label !text-ivory/60">{b.priceBreakdown}</p>
              <ul className="mt-3 space-y-2">
                {q.lines.map((l) => (
                  <li key={l.date} className="flex justify-between gap-4 text-ivory/80">
                    <span>
                      {formatDate(l.date, locale)}
                      {l.rate_name !== "Standard" && <span className="ml-2 text-[0.7rem] text-gold">{l.rate_name}</span>}
                    </span>
                    <span>{formatINR(l.price_paise, locale)}</span>
                  </li>
                ))}
                {q.extra_guest_total_paise > 0 && (
                  <li className="flex justify-between text-ivory/80">
                    <span>{b.extraGuests}</span>
                    <span>{formatINR(q.extra_guest_total_paise, locale)}</span>
                  </li>
                )}
                {q.discount_paise > 0 && (
                  <li className="flex justify-between text-ivory/80">
                    <span>{b.discount}</span>
                    <span>− {formatINR(q.discount_paise, locale)}</span>
                  </li>
                )}
                {q.tax_paise > 0 && (
                  <li className="flex justify-between text-ivory/80">
                    <span>{t(b.tax, { label: q.tax_label, pct: q.tax_percent })}</span>
                    <span>{formatINR(q.tax_paise, locale)}</span>
                  </li>
                )}
              </ul>
              <p className="mt-4 flex justify-between border-t border-ivory/15 pt-4 font-display text-2xl">
                <span>{b.total}</span>
                <span>{formatINR(q.total_paise, locale)}</span>
              </p>
              {q.payment_mode === "pay_at_property" ? (
                <p className="mt-3 text-gold">{b.payAtProperty}</p>
              ) : (
                <div className="mt-3 space-y-1">
                  <p className="flex justify-between text-gold">
                    <span>{q.advance_percent ? t(b.advance, { pct: q.advance_percent }) : b.dueNow}</span>
                    <span>{formatINR(q.due_now_paise, locale)}</span>
                  </p>
                  {q.balance_at_property_paise > 0 && (
                    <p className="flex justify-between text-ivory/70">
                      <span>{b.balance}</span>
                      <span>{formatINR(q.balance_at_property_paise, locale)}</span>
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
