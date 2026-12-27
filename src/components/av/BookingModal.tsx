"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Locale } from "@/lib/i18n";
import { localePath } from "@/lib/i18n";
import { formatINR } from "@/lib/money";
import type { Quote } from "@/lib/domain/pricing";
import { track } from "@/components/site/PageViewTracker";
import { CheckoutError, startCheckout } from "@/components/booking/checkout";
import { Icon } from "./Icons";
import { AV_BOOK, type BookStart } from "./AvRuntime";
import { prepareWhatsApp } from "@/components/booking/whatsapp-tab";
import { stayRequestMessage } from "@/lib/whatsapp-request";
import { fill, waLink } from "./copy";
import { savedAdClick } from "@/components/site/ad-click";
import { useCopy } from "./CopyProvider";

export interface BookRoom {
  id: string;
  slug: string;
  name: string;
  flag: string;
  color: string;
  pricePaise: number;
  max: number;
  image: string | null;
}

const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const parse = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

type Avail = { state: "idle" | "loading" } | { state: "ok"; quote: Quote } | { state: "no"; reason: string };

/**
 * The three-step booking pop-up from the approved design, working against the live system:
 * real availability and server-side prices, a real booking request (the room is held),
 * then the request goes to the property's WhatsApp, or on to online payment where that is enabled.
 */
export function BookingModal({
  locale,
  rooms,
  times,
  whatsapp,
  whatsappLabel,
  policyHref,
  paymentsReady,
  requests,
}: {
  locale: Locale;
  rooms: BookRoom[];
  times: { in: string; out: string };
  whatsapp: string;
  whatsappLabel: string;
  policyHref: string;
  paymentsReady: boolean;
  /** Whether guests may send a request instead of paying the advance. */
  requests: boolean;
}) {
  const c = useCopy(locale).bk;
  const router = useRouter();
  const ta = locale === "ta";
  const dateFmt = (d: Date) => d.toLocaleDateString(ta ? "ta-IN" : "en-GB", { day: "2-digit", month: "short", year: "numeric" });
  const dayFmt = (d: Date) => d.toLocaleDateString(ta ? "ta-IN" : "en-GB", { weekday: "short" });
  const inr = (p: number) => formatINR(p, locale);

  const [open, setOpen] = useState(false);
  const [generic, setGeneric] = useState(true);
  const [slug, setSlug] = useState(rooms[0]?.slug ?? "");
  const [step, setStep] = useState(0);
  const [back, setBack] = useState(false);
  const [guests, setGuests] = useState(2);
  const [cin, setCin] = useState<Date | null>(null);
  const [cout, setCout] = useState<Date | null>(null);
  const [avail, setAvail] = useState<Avail>({ state: "idle" });
  const [form, setForm] = useState({ name: "", phone: "", email: "", eta: 0, req: "" });
  const [errors, setErrors] = useState<Record<string, boolean>>({});
  const [accept, setAccept] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ reference: string; manage: string; payable: boolean; minutes: number; wa: string } | null>(null);
  const planId = useRef<string | undefined>(undefined);
  const [shake, setShake] = useState(0);
  const lastFocus = useRef<HTMLElement | null>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  const room = rooms.find((r) => r.slug === slug) ?? rooms[0];
  const nights = cin && cout ? Math.round((cout.getTime() - cin.getTime()) / 864e5) : 0;
  const max = room?.max ?? 2;
  const g = Math.min(Math.max(guests, 1), max);

  const close = useCallback(() => {
    setOpen(false);
    lastFocus.current?.focus?.();
  }, []);

  // Open from any [data-book] button or openBooking().
  useEffect(() => {
    const onBook = (e: Event) => {
      const start = (e as CustomEvent<BookStart>).detail ?? {};
      const wanted = start.room ?? "";
      planId.current = start.planId;
      const match = rooms.find((r) => r.slug === wanted);
      lastFocus.current = document.activeElement as HTMLElement | null;
      setGeneric(!match);
      if (match) setSlug(match.slug);
      track("booking_started", { locale, id: match?.id });
      if (start.guests) setGuests(start.guests);
      setCin((d) => (start.checkIn ? parse(start.checkIn) : (d ?? addDays(new Date(new Date().setHours(0, 0, 0, 0)), 1))));
      setCout((d) => (start.checkOut ? parse(start.checkOut) : (d ?? addDays(new Date(new Date().setHours(0, 0, 0, 0)), 2))));
      setStep(0);
      setDone(null);
      setError(null);
      setOpen(true);
    };
    window.addEventListener(AV_BOOK, onBook);
    return () => window.removeEventListener(AV_BOOK, onBook);
  }, [rooms, locale]);

  useEffect(() => {
    if (!open) return;
    document.body.classList.add("no-scroll");
    const t = setTimeout(() => closeBtn.current?.focus(), 60);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopImmediatePropagation();
        close();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      clearTimeout(t);
      document.removeEventListener("keydown", onKey, true);
      if (!document.querySelector(".modal.is-open")) document.body.classList.remove("no-scroll");
    };
  }, [open, close]);

  // Live availability and price from the server whenever the stay changes.
  useEffect(() => {
    if (!open || !cin || !cout || !room) return;
    if (nights < 1) return;
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      setAvail({ state: "loading" });
      try {
        const qs = new URLSearchParams({ checkIn: iso(cin), checkOut: iso(cout), adults: String(g), children: "0" });
        const res = await fetch(`/api/v1/availability?${qs}`, { signal: ctl.signal });
        const json = await res.json();
        if (!res.ok) return setAvail({ state: "no", reason: json?.error?.message ?? c.unavailable });
        const r = (json.data.results as { room: { slug: string }; available: boolean; reason: string | null; quote: Quote | null }[]).find((x) => x.room.slug === room.slug);
        if (r?.available && r.quote) setAvail({ state: "ok", quote: r.quote });
        else setAvail({ state: "no", reason: r?.reason ?? c.unavailable });
      } catch (e) {
        if ((e as Error).name !== "AbortError") setAvail({ state: "no", reason: c.error });
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [open, cin, cout, g, room, nights, c.unavailable, c.error]);

  const goStep = (n: number, isBack = false) => {
    setBack(isBack);
    setStep(n);
    setError(null);
    if (n === 1) setTimeout(() => nameRef.current?.focus(), 60);
  };

  const validate = () => {
    const e: Record<string, boolean> = {
      name: form.name.trim().length < 2,
      phone: form.phone.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "").length !== 10,
      email: !/^\S+@\S+\.\S+$/.test(form.email.trim()),
    };
    setErrors(e);
    const first = Object.keys(e).find((k) => e[k]);
    if (first) document.getElementById(`bk-${first}`)?.focus();
    return !first;
  };

  async function confirm(intent: "pay" | "request" = "pay") {
    if (!room || !cin || !cout) return;
    if (!accept) {
      setError(c.accept);
      return;
    }
    // Nothing to pay online: the request goes to the property's WhatsApp.
    const wa = whatsapp && (intent === "request" || !paymentsReady) ? prepareWhatsApp(c.waOpening) : null;
    setBusy(true);
    setError(null);
    try {
      const eta = c.etas[form.eta];
      const res = await fetch("/api/v1/bookings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          roomSlug: room.slug,
          checkIn: iso(cin),
          checkOut: iso(cout),
          adults: g,
          children: 0,
          guest: { fullName: form.name.trim(), email: form.email.trim(), phone: form.phone.trim(), preferredLanguage: locale },
          specialRequests: [form.eta ? `${c.rows.arrival}: ${eta}` : "", form.req.trim()].filter(Boolean).join("\n"),
          acceptPolicies: true,
          intent,
          planId: planId.current,
          ad: savedAdClick(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        const issues = json?.error?.details?.issues as { message: string }[] | undefined;
        throw new Error(issues?.[0]?.message ?? json?.error?.message ?? c.error);
      }
      const d = json.data as { reference: string; token: string; status: string; amountDueNowPaise: number; totalPaise: number; holdMinutes: number };
      track("reservation");
      const payable = paymentsReady && d.status === "pending_payment" && d.amountDueNowPaise > 0;
      const message = stayRequestMessage(
        c,
        {
          reference: d.reference,
          room: room.name,
          checkIn: iso(cin),
          checkOut: iso(cout),
          guests: String(g),
          name: form.name.trim(),
          phone: form.phone.trim(),
          arrival: form.eta ? eta : "",
          requests: form.req,
          totalPaise: d.totalPaise,
        },
        locale,
      );
      const link = payable ? "" : waLink(whatsapp, message);
      const manage = `${localePath(locale, `/booking/${d.reference}`)}?token=${encodeURIComponent(d.token)}`;
      setDone({
        wa: wa ? link : "",
        reference: d.reference,
        manage,
        payable,
        minutes: d.holdMinutes,
      });
      sessionStorage.setItem(`av-bk-${d.reference}`, d.token);
      if (link) wa?.open(link, manage);
      else wa?.cancel();
    } catch (e) {
      wa?.cancel();
      setError(e instanceof Error ? e.message : c.error);
    } finally {
      setBusy(false);
    }
  }

  async function pay() {
    if (!done || !room) return;
    const token = sessionStorage.getItem(`av-bk-${done.reference}`) ?? "";
    setBusy(true);
    try {
      const outcome = await startCheckout({ reference: done.reference, token, description: `${room.name} · ${done.reference}`, locale });
      if (outcome === "paid") router.push(done.manage);
    } catch (e) {
      if (e instanceof CheckoutError && e.code === "payments_not_configured") router.push(done.manage);
      else setError(e instanceof Error ? e.message : c.error);
    } finally {
      setBusy(false);
    }
  }

  const next = () => {
    if (step === 0) {
      if (nights < 1 || avail.state !== "ok") return setShake((n) => n + 1);
      goStep(1);
    } else if (step === 1) {
      if (validate()) goStep(2);
    } else void confirm();
  };

  if (!room) return null;
  const quote = avail.state === "ok" ? avail.quote : null;
  const labels = [
    [c.cancel, c.toDetails],
    [c.back, c.toReview],
    [c.back, busy ? c.sending : paymentsReady ? c.payConfirm : whatsapp ? c.waSend : c.confirm],
  ];
  const field = (k: "name" | "phone" | "email") => ({
    value: form[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      setForm((f) => ({ ...f, [k]: e.target.value }));
      setErrors((x) => ({ ...x, [k]: false }));
    },
  });

  return (
    <div className={`bk${open ? " is-open" : ""}`} role="dialog" aria-modal="true" aria-labelledby="bk-title" aria-hidden={!open} onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="bk__panel">
        <button ref={closeBtn} className="bk__close" type="button" aria-label={c.close} onClick={close}>
          <Icon id="i-x" />
        </button>
        <div className="bk__head">
          <span className="bk__thumb">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {room.image && <img src={room.image} alt="" />}
          </span>
          <div>
            <div className="bk__tags">
              <span className="bk__cat" style={{ ["--c" as string]: room.color, ["--ci" as string]: "rgb(var(--av-navy))" }}>
                {room.flag}
              </span>
              <span className="bk__direct">
                <Icon id="i-star" />
                {c.direct}
              </span>
            </div>
            <h2 className="bk__title" id="bk-title">
              {fill(c.reserve, { room: room.name })}
            </h2>
            <p className="bk__meta">
              <b>{inr(room.pricePaise)}</b> {fill(c.meta, { price: "", n: room.max }).replace(/^\s*/, "")}
            </p>
            {generic && (
              <select className="bk__pick" aria-label={c.choose} value={room.slug} onChange={(e) => setSlug(e.target.value)}>
                {rooms.map((r) => (
                  <option key={r.slug} value={r.slug}>
                    {r.name} · {inr(r.pricePaise)}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
        <ol className="bk__steps" aria-label={c.stepsLabel}>
          {[
            ["i-cal", c.steps[0]],
            ["i-users", c.steps[1]],
            ["i-card", c.steps[2]],
          ].map(([icon, label], i) => (
            <li key={label}>
              <button
                className={`bk__step${!done && i === step ? " is-active" : ""}${done || i < step ? " is-done" : ""}`}
                type="button"
                aria-current={!done && i === step ? "step" : undefined}
                onClick={() => !done && i < step && goStep(i, true)}
              >
                <Icon id={icon as "i-cal"} />
                <span>{label}</span>
              </button>
            </li>
          ))}
        </ol>
        <div className="bk__body">
          {/* Step 1 */}
          <div className={`bk__pane${!done && step === 0 ? " is-active" : ""}${back ? " is-back" : ""}`}>
            <div className="bk__grid">
              <div>
                <span className="bk__label">{c.checkIn}</span>
                <label className="bk__date">
                  <span>
                    <b>{cin ? dateFmt(cin) : ""}</b>
                    <em>{cin ? dayFmt(cin) : ""}</em>
                  </span>
                  <Icon id="i-cal" />
                  <input
                    type="date"
                    aria-label={c.checkIn}
                    min={iso(new Date())}
                    value={cin ? iso(cin) : ""}
                    onClick={(e) => (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.()}
                    onChange={(e) => {
                      if (!e.target.value) return;
                      const d = parse(e.target.value);
                      setCin(d);
                      if (!cout || cout <= d) setCout(addDays(d, 1));
                    }}
                  />
                </label>
              </div>
              <div>
                <span className="bk__label">{c.checkOut}</span>
                <label className="bk__date">
                  <span>
                    <b>{cout ? dateFmt(cout) : ""}</b>
                    <em>{cout ? dayFmt(cout) : ""}</em>
                  </span>
                  <Icon id="i-cal" />
                  <input
                    type="date"
                    aria-label={c.checkOut}
                    min={cin ? iso(addDays(cin, 1)) : undefined}
                    value={cout ? iso(cout) : ""}
                    onClick={(e) => (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.()}
                    onChange={(e) => e.target.value && setCout(parse(e.target.value))}
                  />
                </label>
              </div>
              <div>
                <span className="bk__label">
                  {c.guests} <span>{fill(c.max, { n: max })}</span>
                </span>
                <div className="bk__guests">
                  <button className="bk__pm" type="button" aria-label={c.fewer} disabled={g <= 1} onClick={() => setGuests(g - 1)}>
                    −
                  </button>
                  <output key={g} className="bump">
                    <Icon id="i-users" />
                    <span>{fill(g > 1 ? c.guestsN : c.guestN, { n: g })}</span>
                  </output>
                  <button className="bk__pm" type="button" aria-label={c.more} disabled={g >= max} onClick={() => setGuests(g + 1)}>
                    +
                  </button>
                </div>
              </div>
              <div key={shake} className={`bk__nights${nights < 1 || avail.state === "no" ? " is-bad" : ""}${shake ? " is-shake" : ""}`}>
                <b>
                  <Icon id="i-clock" />
                  <span>{nights < 1 ? c.later : fill(nights > 1 ? c.nights : c.night, { n: nights })}</span>
                </b>
                <span>{fill(c.times, { in: times.in, out: times.out })}</span>
              </div>
            </div>
            <div className="bk__total" aria-live="polite">
              <small>{avail.state === "loading" ? c.checking : avail.state === "no" ? avail.reason : fill(c.estimate, { n: nights })}</small>
              <b>{quote ? inr(quote.total_paise) : avail.state === "no" ? "—" : "…"}</b>
            </div>
          </div>
          {/* Step 2 */}
          <div className={`bk__pane${!done && step === 1 ? " is-active" : ""}${back ? " is-back" : ""}`}>
            <div className="bk__grid">
              <div className={`bk__field${errors.name ? " is-error" : ""}`}>
                <label className="bk__label" htmlFor="bk-name">{c.name}</label>
                <input id="bk-name" ref={nameRef} autoComplete="name" {...field("name")} />
                <span className="bk__err">{c.nameErr}</span>
              </div>
              <div className={`bk__field${errors.phone ? " is-error" : ""}`}>
                <label className="bk__label" htmlFor="bk-phone">{c.phone}</label>
                <input id="bk-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="+91" {...field("phone")} />
                <span className="bk__err">{c.phoneErr}</span>
              </div>
              <div className={`bk__field${errors.email ? " is-error" : ""}`}>
                <label className="bk__label" htmlFor="bk-email">{c.email}</label>
                <input id="bk-email" type="email" autoComplete="email" aria-describedby="bk-email-help" {...field("email")} />
                <span className="bk__err">{c.emailErr}</span>
                <small id="bk-email-help" className="bk__help">{paymentsReady ? c.emailHelp : c.waEmailHelp}</small>
              </div>
              <div className="bk__field">
                <label className="bk__label" htmlFor="bk-eta">{c.eta}</label>
                <select id="bk-eta" value={form.eta} onChange={(e) => setForm((f) => ({ ...f, eta: Number(e.target.value) }))}>
                  {c.etas.map((label, i) => (
                    <option key={label} value={i}>{label}</option>
                  ))}
                </select>
              </div>
              <div className="bk__field bk__field--full">
                <label className="bk__label" htmlFor="bk-req">{c.requests}</label>
                <textarea id="bk-req" placeholder={c.requestsPh} maxLength={900} value={form.req} onChange={(e) => setForm((f) => ({ ...f, req: e.target.value }))} />
              </div>
            </div>
          </div>
          {/* Step 3 */}
          <div className={`bk__pane${!done && step === 2 ? " is-active" : ""}${back ? " is-back" : ""}`}>
            <div className="bk__sum">
              {[
                [c.rows.stay, room.name],
                [c.rows.in, cin ? `${dayFmt(cin)}, ${dateFmt(cin)} · ${times.in}` : ""],
                [c.rows.out, cout ? `${dayFmt(cout)}, ${dateFmt(cout)} · ${times.out}` : ""],
                [c.rows.guests, String(g)],
                [c.rows.guest, `${form.name} · ${form.phone}`],
                [c.rows.email, form.email],
                ...(form.eta ? [[c.rows.arrival, c.etas[form.eta]]] : []),
                ...(form.req.trim() ? [[c.rows.requests, form.req.trim()]] : []),
              ].map(([a, b]) => (
                <div className="bk__row" key={`${a}${b}`}>
                  <span>{a}</span>
                  <b>{b}</b>
                </div>
              ))}
            </div>
            {quote && (
              <div className="bk__bill">
                <div className="bk__row">
                  <span>{fill(c.perNight, { price: inr(Math.round(quote.room_subtotal_paise / Math.max(quote.nights, 1))), n: quote.nights })}</span>
                  <b>{inr(quote.room_subtotal_paise)}</b>
                </div>
                {quote.extra_guest_total_paise > 0 && (
                  <div className="bk__row">
                    <span>{c.extra}</span>
                    <b>{inr(quote.extra_guest_total_paise)}</b>
                  </div>
                )}
                {quote.discount_paise > 0 && (
                  <div className="bk__row">
                    <span>{c.discount}</span>
                    <b>− {inr(quote.discount_paise)}</b>
                  </div>
                )}
                {quote.tax_paise > 0 && (
                  <div className="bk__row">
                    <span>{`${quote.tax_label} (${quote.tax_percent}%)`}</span>
                    <b>{inr(quote.tax_paise)}</b>
                  </div>
                )}
                <div className="bk__row">
                  <span>{c.total}</span>
                  <b>{inr(quote.total_paise)}</b>
                </div>
                {paymentsReady && quote.due_now_paise > 0 && quote.due_now_paise < quote.total_paise && (
                  <div className="bk__row bk__row--sub">
                    <span>{c.dueNow} · {c.atProperty}</span>
                    <b>{inr(quote.due_now_paise)} · {inr(quote.balance_at_property_paise)}</b>
                  </div>
                )}
              </div>
            )}
            <label className="bk__accept">
              <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} />
              <span>
                {c.accept}.{" "}
                <a href={policyHref} target="_blank" rel="noopener">{c.policy}</a>
              </span>
            </label>
            <p className="bk__note">
              <Icon id="i-chat" />
              <span>{!paymentsReady && whatsapp ? fill(c.waNote, { n: whatsappLabel }) : c.note}</span>
            </p>
          </div>
          <div className={`bk__done${done ? " is-active" : ""}`}>
            <span className="bk__tick">
              <Icon id="i-check" />
            </span>
            <h3>{done?.payable ? c.heldTitle : done?.wa ? c.waDoneTitle : c.doneTitle}</h3>
            {done && (
              <>
                <p>{done.payable ? fill(c.heldText, { ref: done.reference, n: done.minutes }) : fill(done.wa ? c.waDoneText : c.doneText, { ref: done.reference })}</p>
                <div className="bk__done-ctas">
                  {done.payable && (
                    <button className="btn btn--saffron" type="button" disabled={busy} onClick={() => void pay()}>
                      {c.pay}
                    </button>
                  )}
                  {done.wa && (
                    <a className="btn btn--saffron" href={done.wa} target="_blank" rel="noopener">
                      <Icon id="i-wa" />
                      {c.waAgain}
                    </a>
                  )}
                  <a className={done.wa ? "btn btn--line" : "btn"} href={done.manage}>
                    {c.view}
                  </a>
                  {!done.wa && whatsapp && (
                    <a className="btn btn--line" href={waLink(whatsapp, fill(c.waMsg, { ref: done.reference }))} target="_blank" rel="noopener">
                      <Icon id="i-wa" />
                      {c.waConfirm}
                    </a>
                  )}
                </div>
              </>
            )}
          </div>
          {error && (
            <p className="bk__error" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="bk__actions" hidden={!!done}>
          <button className="btn btn--line" type="button" onClick={() => (step === 0 ? close() : goStep(step - 1, true))}>
            {labels[step][0]}
          </button>
          {step === 2 && paymentsReady && requests && (
            <button className="btn btn--line" type="button" disabled={busy} onClick={() => void confirm("request")}>
              {c.requestOnly}
            </button>
          )}
          <button className="btn btn--saffron" type="button" disabled={busy || (step === 0 && avail.state === "loading")} onClick={next}>
            {labels[step][1]} {step < 2 && <Icon id="i-arrow" />}
          </button>
        </div>
        <p className="bk__trust">
          <Icon id="i-shield" />
          <span>{c.trust}</span>
        </p>
      </div>
    </div>
  );
}
