"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { TripView } from "@/server/services/trip";
import { apiCall } from "@/components/admin/ApiForm";
import { Ic } from "@/components/avx/Icon";
import { toast } from "@/components/avx/toast";
import { addDays, formatDate } from "@/lib/dates";
import { JCOPY } from "@/components/journey/copy";
import { LIKES, likeText, type JourneyAsk, type Like } from "@/lib/domain/journey";
import { guestProblem, type PlanGuest } from "@/lib/domain/plan-guest";
import { GuestFields, useGuest } from "./guest-details";
import { RoadMap } from "./RoadMap";
import { StartPicker } from "./StartPicker";
import { PLAN_STYLES, START_KEYS, startOf, applyNote, clock, defaultAnswers, isShown, lasts, planText, questionLabel, say, type Answers, type PlanItem, type PlanStyle, type Question, type TripLocale } from "@/lib/domain/trip";

const COPY = {
  en: {
    go: "Plan my trip", busy: "Planning…", empty: "Fill the form and press Plan my trip to see the itinerary.", mic: "Record voice note", listening: "Listening… speak now", noMic: "Voice notes need Chrome, Edge or Safari. Please type your plan instead.", micBlocked: "Allow the microphone in your browser to record a voice note", heardNothing: "Could not hear anything. Try again.", heard: "Voice note added",
    free: "We are 4 people coming from Chennai by train, reaching Tirunelveli at 6 AM on 3 Jan, staying until 5 January…", saved: "saved", title: "Your {n}-day trip", from: " from {p}", people: "{n} people", person: "1 person", to: " to {p}", cab: "cab needed", elders: "elders-friendly pace", style: "Plan style",
    read: "Read from your note:", change: "Change the plan:", breaks: "Refreshment & rest breaks", late: "Start 1 hour later", back: "Bring back {n} removed", orX: "or press × on a temple to remove it", remove: "Remove {p}", day: "Day {n}", time: "Time", plan: "Plan", notes: "Notes", drive: "{t} drive", driving: "about {t} of driving", temples: "{n} temples", temple: "1 temple",
    left: "Not enough time for: {p}. Add a day to cover the rest.", skipped: "More temples ({n}) will be added once we have confirmed their timings.", free_: "Available", booked: "Booked", upTo: "up to {n} guests", later: "Driver, priest and flowers contacts", laterV: "Shared after booking", book: "Book a room for these dates", wa: "Send plan to WhatsApp", yes: "Yes",
    atStay: "starting at Ananta Vihara", credits: "Photo credits", approx: "Drive times are approximate. Please confirm darshan timings with the temple, especially on festival days.", styles: PLAN_STYLES as Record<PlanStyle, string>, none: "No temples fit this plan yet. Try another arrival time or add a day.",
  },
  ta: {
    go: "பயணத்தைத் திட்டமிடு", busy: "திட்டமிடுகிறது…", empty: "படிவத்தை நிரப்பி ‘பயணத்தைத் திட்டமிடு’ என்பதை அழுத்தவும்.", mic: "குரல் பதிவு", listening: "கேட்கிறது… பேசுங்கள்", noMic: "குரல் பதிவுக்கு Chrome, Edge அல்லது Safari தேவை. தயவுசெய்து எழுதவும்.", micBlocked: "குரல் பதிவு செய்ய மைக்ரோஃபோனை அனுமதிக்கவும்", heardNothing: "எதுவும் கேட்கவில்லை. மீண்டும் முயற்சிக்கவும்.", heard: "குரல் பதிவு சேர்க்கப்பட்டது",
    free: "நாங்கள் 4 பேர், ரயிலில் வருகிறோம், 2 நாட்கள் தங்குவோம்…", saved: "சேமிக்கப்பட்டது", title: "உங்கள் {n} நாள் பயணம்", from: " · {p}", people: "{n} பேர்", person: "1 நபர்", to: " → {p}", cab: "கார் தேவை", elders: "மூத்தோருக்கேற்ற வேகம்", style: "திட்ட வடிவம்",
    read: "உங்கள் குறிப்பிலிருந்து:", change: "திட்டத்தை மாற்ற:", breaks: "சிற்றுண்டி, ஓய்வு இடைவேளைகள்", late: "1 மணி நேரம் தாமதமாகத் தொடங்கு", back: "நீக்கிய {n} இடங்களை மீண்டும் சேர்", orX: "ஒரு கோயிலை நீக்க × அழுத்தவும்", remove: "{p} நீக்கு", day: "நாள் {n}", time: "நேரம்", plan: "திட்டம்", notes: "குறிப்புகள்", drive: "{t} பயணம்", driving: "சுமார் {t} பயணம்", temples: "{n} கோயில்கள்", temple: "1 கோயில்",
    left: "நேரம் போதவில்லை: {p}. மீதியைப் பார்க்க ஒரு நாளைச் சேர்க்கவும்.", skipped: "நேரங்களை உறுதி செய்தபின் மேலும் {n} கோயில்கள் சேர்க்கப்படும்.", free_: "கிடைக்கும்", booked: "முன்பதிவானது", upTo: "{n} பேர் வரை", later: "ஓட்டுநர், அர்ச்சகர், பூ தொடர்புகள்", laterV: "முன்பதிவுக்குப் பின் பகிரப்படும்", book: "இந்தத் தேதிகளில் அறை முன்பதிவு", wa: "திட்டத்தை WhatsApp-இல் அனுப்பு", yes: "ஆம்",
    atStay: "அனந்த விஹாராவிலிருந்து", credits: "புகைப்பட உரிமைகள்", approx: "பயண நேரங்கள் தோராயமானவை. தரிசன நேரத்தைக் கோயிலில் உறுதி செய்துகொள்ளவும், குறிப்பாகத் திருவிழா நாட்களில்.", styles: { road: "சாலை வரைபடம்", timeline: "நேர வரிசை", table: "அட்டவணை", cards: "நாள் அட்டைகள்", route: "பாதை" } as Record<PlanStyle, string>, none: "இந்தத் திட்டத்தில் கோயில்கள் பொருந்தவில்லை. வேறு வருகை நேரம் அல்லது கூடுதல் நாளை முயற்சிக்கவும்.",
  },
};
const put = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));

interface Recognition { lang: string; interimResults: boolean; onresult: (e: { results: { 0: { transcript: string } }[] }) => void; onend: () => void; onerror: (e: { error: string }) => void; start: () => void; stop: () => void }

export interface TripStay { checkIn: string; checkOut: string; guests: number; planId: string }

/** What the website offers on top of the questions: chosen temples, tastes, a budget and the AI's help. */
export interface TripExtras { temples: { slug: string; name: string }[]; picked: string[]; places: string[]; ai: boolean }

export function TripPlanner({ questions, style: startStyle, today, photos, locale = "en", send, onBook, heading, extras, around }: {
  questions: Question[]; style: PlanStyle; today: string; photos: string[]; locale?: TripLocale;
  /** Sends the answers to the planner; null when it failed (the caller has shown why). */
  send?: (input: object) => Promise<TripView | null>; onBook: (stay: TripStay) => void; heading: { title: string; text: string };
  extras?: TripExtras;
  /** Wraps the written plan, for the website's journey tabs. */
  around?: (trip: TripView, plan: ReactNode, guest: PlanGuest | null) => ReactNode;
}) {
  const c = COPY[locale];
  const [answers, setAnswers] = useState<Answers>(() => defaultAnswers(questions, today));
  const [trip, setTrip] = useState<TripView | null>(null);
  const [excluded, setExcluded] = useState<string[]>([]);
  const [late, setLate] = useState(false);
  const [style, setStyle] = useState<PlanStyle>(startStyle);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; field?: string } | null>(null);
  const [listening, setListening] = useState(false);
  const [picked, setPicked] = useState<string[]>(extras?.picked ?? []);
  const [likes, setLikes] = useState<Like[]>([]);
  const [budget, setBudget] = useState("");
  const [useAi, setUseAi] = useState(true);
  const [step, setStep] = useState(0);
  const guest = useGuest();
  /** The person the plan on screen was made for. */
  const [owner, setOwner] = useState<PlanGuest | null>(null);
  const [bad, setBad] = useState<keyof PlanGuest | null>(null);
  const j = JCOPY[locale];
  const voice = useRef(false);
  const rec = useRef<Recognition | null>(null);
  const out = useRef<HTMLElement>(null);
  const day = (d: string, o: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) => formatDate(d, locale, o);

  // Says what is happening while the guest waits; the AI's advice can take a while.
  const waiting = busy && Boolean(extras);
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => setStep((s) => Math.min(s + 1, j.steps.length - 1)), 2600);
    return () => { clearInterval(t); setStep(0); };
  }, [waiting, j.steps.length]);

  async function plan(next: { answers?: Answers; excluded?: string[]; late?: boolean }, fresh: boolean) {
    // The note is read here too, so the form shows what was understood.
    const a = fresh ? applyNote(questions, next.answers ?? answers, today, locale).answers : (next.answers ?? answers);
    const ex = next.excluded ?? excluded;
    const lt = next.late ?? late;
    const who = !extras ? null : fresh ? guest : owner;
    const wrong = who && guestProblem(who);
    setBad(wrong);
    if (wrong) {
      setError({ text: j.bad[wrong] });
      document.getElementById(`trip-${wrong}`)?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    const journey: JourneyAsk | undefined = extras && { temples: picked, budget: budget ? Math.round(+budget) : null, likes, ai: useAi };
    const input = { answers: a, locale, excluded: ex, late: lt, voice: voice.current, ...(journey && { journey }), ...(who && { guest: who }), ...(!fresh && trip && { planId: trip.id }) };
    try {
      const t = send ? await send(input) : await apiCall<TripView>("/api/v1/trip", "POST", input);
      if (!t) return;
      setAnswers(a);
      setExcluded(ex);
      setLate(lt);
      setTrip(t);
      setOwner(who);
      if (fresh) requestAnimationFrame(() => out.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" }));
    } catch (e) {
      const field = (e as { details?: { field?: string } }).details?.field;
      setError({ text: e instanceof Error ? e.message : "", field });
      if (field) document.getElementById(`tq-${field}`)?.focus();
    } finally {
      setBusy(false);
    }
  }
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void plan({ excluded: [], late: false }, true);
  };

  const record = () => {
    if (listening) return rec.current?.stop();
    const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
    const SR = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!SR) return toast(c.noMic, "error");
    const r = new SR();
    rec.current = r;
    r.lang = locale === "ta" ? "ta-IN" : "en-IN";
    r.interimResults = false;
    r.onresult = (e) => {
      const said = e.results[0][0].transcript;
      setAnswers((a) => ({ ...a, free: `${a.free ? `${a.free} ` : ""}${said}` }));
      voice.current = true;
      toast(c.heard);
    };
    r.onend = () => setListening(false);
    r.onerror = (e) => { setListening(false); toast(e.error === "not-allowed" || e.error === "audio-capture" ? c.micBlocked : c.heardNothing, "error"); };
    try { r.start(); setListening(true); } catch { toast(c.micBlocked, "error"); }
  };

  const set = (k: string, v: string | boolean) => { setAnswers((a) => ({ ...a, [k]: v })); if (error?.field === k) setError(null); };
  const start = startOf(answers);
  const field = (q: Question) => {
    const v = answers[q.key];
    const label = questionLabel(q, answers, locale);
    const ref = `tq-${q.key}`;
    if (q.type === "toggle") return <label key={q.key} className="toggle jq jq--wide"><input id={ref} type="checkbox" checked={v === true} onChange={(e) => set(q.key, e.target.checked)} /><span />{label}</label>;
    const text = String(v ?? "");
    if (q.type === "voice")
      return (
        <div key={q.key} className="field jq jq--wide">
          <label htmlFor={ref}>{label}</label>
          <textarea id={ref} value={text} maxLength={1200} required={q.required} placeholder={q.key === "free" ? c.free : say(q.ph, locale)} onChange={(e) => set(q.key, e.target.value)} />
          {q.key === "free" && <button className="btn btn--ghost btn--sm" type="button" style={{ marginTop: "0.5rem", justifySelf: "start" }} aria-pressed={listening} onClick={record}><Ic n="mic" />{listening ? c.listening : c.mic}</button>}
        </div>
      );
    return (
      <div key={q.key} className="field jq">
        <label htmlFor={ref}>{label}</label>
        {q.type === "select" ? (
          <select id={ref} value={text} onChange={(e) => set(q.key, e.target.value)}>{q.options.map((o) => <option key={o} value={o}>{say(o, locale)}</option>)}</select>
        ) : (
          <input id={ref} type={q.type} value={text} required={q.required && !(q.key === "from" && start !== "home")} maxLength={200} placeholder={say(q.ph, locale)} {...(q.type === "number" && { min: 1, max: q.key === "people" ? 30 : undefined })} {...(q.key === "arrdate" && { min: today })} {...(q.key === "from" && extras && { list: "trip-places" })} aria-invalid={error?.field === q.key || undefined} onChange={(e) => set(q.key, e.target.value)} />
        )}
      </div>
    );
  };

  const P = trip?.plan;
  const dayDate = (i: number) => day(addDays(P!.arrival, i), { weekday: "short", day: "numeric", month: "short" });
  const dayName = (i: number) => `${put(c.day, { n: i + 1 })} · ${dayDate(i)}`;
  const title = P ? put(c.title, { n: P.count }) + (P.point || P.from ? put(c.from, { p: P.point ? say(P.point, locale) : P.from }) : "") : "";
  const cut = (x: PlanItem) => x.kind === "temple" && <button className="linkbtn jp-x" type="button" disabled={busy} aria-label={put(c.remove, { p: x.txt })} title={put(c.remove, { p: x.txt })} onClick={() => void plan({ excluded: [...excluded, x.id!] }, false)}><Ic n="x" /></button>;
  const short = (s: string) => s.split(",")[0];

  const flip = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);
  const more = extras && (
    <div className="jform">
      <fieldset>
        <legend>{j.pick}</legend>
        <p className="hint">{j.pickHint}</p>
        <div className="jform__temples">{extras.temples.map((t) => <label key={t.slug} className="jform__temple"><input type="checkbox" checked={picked.includes(t.slug)} onChange={() => setPicked(flip(picked, t.slug))} /><span>{t.name}</span></label>)}</div>
      </fieldset>
      <fieldset>
        <legend>{j.likes}</legend>
        <div className="chips">{(Object.keys(LIKES) as Like[]).map((l) => <button key={l} type="button" className="chip chip--sm" aria-pressed={likes.includes(l)} onClick={() => setLikes(flip(likes, l))}>{likeText(l, locale)}</button>)}</div>
      </fieldset>
      <div className="jq-grid">
        <div className="field jq"><label htmlFor="trip-budget">{j.budget}</label><input id="trip-budget" type="number" inputMode="numeric" min={500} max={5000000} step={1} placeholder={j.budgetPh} value={budget} onChange={(e) => setBudget(e.target.value)} /></div>
      </div>
      {extras.ai && <label className="toggle"><input type="checkbox" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} /><span />{j.ai}</label>}
      <datalist id="trip-places">{extras.places.map((p) => <option key={p} value={p} />)}</datalist>
    </div>
  );

  const body = () => {
    if (!P) return null;
    if (style === "road")
      return <RoadMap plan={P} locale={locale} dayName={dayName} cut={cut} credits={c.credits} dayNote={(n, m) => [n === 1 ? c.temple : put(c.temples, { n }), m > 0 && put(c.driving, { t: lasts(m, locale) })].filter(Boolean).join(" · ")} />;
    if (style === "table")
      return <div className="tbl-wrap"><table><thead><tr><th>{put(c.day, { n: "" }).trim()}</th><th>{c.time}</th><th>{c.plan}</th><th>{c.notes}</th><th><span className="sr">×</span></th></tr></thead><tbody>
        {P.days.map((d, i) => d.map((x, k) => <tr key={`${i}-${k}`}>{k === 0 && <td rowSpan={d.length}><b>{put(c.day, { n: i + 1 })}</b><small>{dayDate(i)}</small></td>}<td><b>{clock(x.m, locale)}</b></td><td>{x.txt}</td><td>{x.sub}{x.mins ? <small>{put(c.drive, { t: lasts(x.mins, locale) })}</small> : null}</td><td>{cut(x)}</td></tr>))}
      </tbody></table></div>;
    if (style === "cards")
      return <div className="dcards">{P.days.map((d, i) => {
        const n = d.filter((x) => x.kind === "temple").length;
        // eslint-disable-next-line @next/next/no-img-element -- small room photo already served by this site
        return <article className="dcard" key={i} style={{ ["--i" as string]: i }}>{photos.length > 0 && <img src={photos[i % photos.length]} alt="" loading="lazy" />}<div className="dcard__body"><span className="ph__eyebrow">{dayName(i)}</span><h4>{n === 1 ? c.temple : put(c.temples, { n })}</h4><ul>{d.map((x, k) => <li key={k}><time>{clock(x.m, locale)}</time><span>{x.txt}</span>{cut(x)}</li>)}</ul></div></article>;
      })}</div>;
    if (style === "route")
      return P.days.map((d, i) => {
        const stops = d.filter((x) => x.kind === "temple" || x.kind === "travel" || x.kind === "stay");
        return <div key={i}><h4 className="mini-h">{dayName(i)} <small>{put(c.driving, { t: lasts(d.reduce((a, x) => a + (x.mins ?? 0), 0), locale) })}</small></h4><ol className="route">{stops.flatMap((x, k) => [...(k && x.mins ? [<li className="route__leg" key={`l${k}`}>{lasts(x.mins, locale)}</li>] : []), <li className={`route__stop route__stop--${x.kind}`} key={k}><b>{x.txt}</b><small>{clock(x.m, locale)}</small>{cut(x)}</li>])}</ol></div>;
      });
    return P.days.map((d, i) => <div key={i}><h4 className="mini-h">{put(c.day, { n: i + 1 })} <small>{dayDate(i)}</small></h4><ul className="itin">{d.map((x, k) => <li key={k} className={`itin--${x.kind}`}><time>{clock(x.m, locale)}</time><div><b>{x.txt}</b>{cut(x)}{x.sub && <small>{x.sub}</small>}</div></li>)}</ul></div>);
  };

  return (
    <div className={extras ? "trip-wide" : "grid g-12"}>
      <section className="card card--sandal">
        <div className="card__head"><div><h3>{heading.title}</h3><p>{heading.text}</p></div></div>
        <form className="form" onSubmit={submit}>
          {extras && <GuestFields id="trip" locale={locale} look="trip" bad={bad} onEdit={() => { if (bad) { setBad(null); setError(null); } }} />}
          <StartPicker answers={answers} onChange={setAnswers} locale={locale} />
          <div className="jq-grid">{questions.filter((q) => isShown(q, answers, questions) && !START_KEYS.includes(q.key) && !(q.key === "from" && start === "stay")).map(field)}</div>
          {more}
          {error && <p className="hint" role="alert" style={{ color: "rgb(var(--red))", fontWeight: 600 }}>{error.text}</p>}
          <button className="btn btn--saffron" type="submit" disabled={busy}><Ic n="map" />{busy && !trip ? c.busy : c.go}</button>
          {waiting && <p className="jform__wait" role="status">{j.steps[step]}</p>}
        </form>
      </section>
      <section className="card" ref={out} aria-live="polite" aria-busy={busy}>
        {!trip || !P ? <div className="empty"><Ic n="map" /><p>{c.empty}</p></div> : ((around ?? ((_, x) => x)) as NonNullable<typeof around>)(trip,
          <>
            <div className="card__head card__head--wrap">
              <div>
                <span className="ph__eyebrow">{trip.code} · {c.saved}</span>
                <h3>{title}</h3>
                <p>{[P.people === 1 ? c.person : put(c.people, { n: P.people }), P.start === "stay" ? c.atStay : say(P.vehicle, locale) + (P.point ? put(c.to, { p: say(P.point, locale) }) : ""), P.cab && c.cab, P.elders && c.elders, `${day(P.checkIn)} → ${day(addDays(P.arrival, P.count - 1))}`].filter(Boolean).join(" · ")}</p>
              </div>
              <div className="seg" role="group" aria-label={c.style}>{(Object.keys(PLAN_STYLES) as PlanStyle[]).map((k) => <button key={k} type="button" aria-pressed={style === k} onClick={() => setStyle(k)}>{c.styles[k]}</button>)}</div>
            </div>
            {P.got.length > 0 && <div className="info" style={{ marginBottom: "0.875rem" }}><Ic n="spark" /><span><b>{c.read}</b> {P.got.join(" · ")}</span></div>}
            <div className="plan-tools">
              <span>{c.change}</span>
              {questions.some((q) => q.key === "breaks") && <button className="chip chip--sm" type="button" disabled={busy} aria-pressed={answers.breaks === true} onClick={() => void plan({ answers: { ...answers, breaks: answers.breaks !== true } }, false)}>{c.breaks}</button>}
              <button className="chip chip--sm" type="button" disabled={busy} aria-pressed={late} onClick={() => void plan({ late: !late }, false)}>{c.late}</button>
              {excluded.length > 0 && <button className="chip chip--sm" type="button" disabled={busy} onClick={() => void plan({ excluded: [] }, false)}>{put(c.back, { n: excluded.length })}</button>}
              <small>{c.orX}</small>
            </div>
            {body()}
            {!P.days.some((d) => d.some((x) => x.kind === "temple")) && <p className="hint">{c.none}</p>}
            {P.left.length > 0 && <p className="hint">{put(c.left, { p: P.left.map(short).join(", ") })}</p>}
            {P.skipped > 0 && <p className="hint">{put(c.skipped, { n: P.skipped })}</p>}
            <div className="kv" style={{ marginTop: "0.875rem" }}>
              {trip.rooms?.map((r) => <div key={r.name}><span>{r.name} · {day(P.checkIn)} → {day(P.checkOut)}</span><b style={{ color: `rgb(var(${r.free ? "--green" : "--red"}))` }}>{r.free ? c.free_ : c.booked}{r.free && P.people > r.max ? ` · ${put(c.upTo, { n: r.max })}` : ""}</b></div>)}
              {P.extra.map(([l, v]) => <div key={l}><span>{l}</span><b>{v}</b></div>)}
              {trip.contacts.map((x) => <div key={x.phone + x.name}><span>{x.kind}: {x.name}</span><b><a href={`tel:${x.phone.replace(/[^+\d]/g, "")}`}>{x.phone}</a></b></div>)}
              {trip.contactsLater && <div><span>{c.later}</span><b>{c.laterV}</b></div>}
            </div>
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginTop: "1rem" }}>
              <button className="btn btn--saffron" type="button" onClick={() => onBook({ checkIn: P.checkIn, checkOut: P.checkOut, guests: P.people, planId: trip.id })}><Ic n="book" />{c.book}</button>
              <a className="btn btn--ghost" href={`https://wa.me/?text=${encodeURIComponent(planText(P, `Ananta Vihara · ${title}`, dayName, locale))}`} target="_blank" rel="noopener noreferrer"><Ic n="wa" />{extras ? j.waShare : c.wa}</a>
            </div>
            <p className="hint" style={{ marginTop: "0.625rem" }}>{c.approx}</p>
          </>, owner
        )}
      </section>
    </div>
  );
}
