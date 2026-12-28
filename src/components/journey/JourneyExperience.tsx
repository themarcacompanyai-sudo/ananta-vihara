"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { BedDouble, Bookmark, BookmarkCheck, CarFront, Coffee, Download, House, Landmark, LoaderCircle, MapPinned, MessageCircle, Play, Share2, Sparkles } from "lucide-react";
import { apiCall } from "@/components/admin/ApiForm";
import { toast } from "@/components/avx/toast";
import { PhotoCredits } from "@/components/av/PhotoCredits";
import { TEMPLE_PHOTOS } from "@/components/av/temple-photos";
import { formatDate } from "@/lib/dates";
import { directionsUrl } from "@/lib/geo";
import type { PlanGuest } from "@/lib/domain/plan-guest";
import { journeyDays, planMessage } from "@/lib/journey-message";
import { waDigits } from "@/lib/whatsapp-request";
import { localePath } from "@/lib/i18n";
import { clock, lasts } from "@/lib/domain/trip";
import type { Journey } from "@/lib/domain/journey";
import { COST_NAMES, JCOPY, kmText, put, rupees } from "./copy";
import type { Cue } from "./JourneyMap";

const Wait = () => <div className="jmap jmap--off"><LoaderCircle className="is-turning" aria-hidden /></div>;
const loadMap = () => import("./JourneyMap");
const JourneyMap = dynamic(loadMap, { ssr: false, loading: Wait });

/** A finished journey: the animated map in one tab, the written plan (`children`) with its costs in the other. */
export function JourneyExperience({ journey: j, token, saved: wasSaved = false, saveNow = false, owner, code, whatsapp, children }: {
  journey: Journey; token: string | null; saved?: boolean;
  /** The guest has just signed in to save this journey. */
  saveNow?: boolean;
  /** Who it was planned for. A shared link knows only the name. */
  owner?: Pick<PlanGuest, "name"> & Partial<PlanGuest>; code?: string;
  /** The property's number, to offer the guest their plan on WhatsApp. */
  whatsapp?: string; children: ReactNode;
}) {
  const locale = j.locale;
  const c = JCOPY[locale];
  const router = useRouter();
  const [tab, setTab] = useState<"map" | "plan">("plan");
  const [cue, setCue] = useState<Cue | null>(null);
  const [day, setDay] = useState(0);
  const [saved, setSaved] = useState(wasSaved);
  const [busy, setBusy] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const n = useRef(0);

  const ask = useCallback((what: Omit<Cue, "n">) => {
    setCue({ n: ++n.current, ...what });
    setTab("map");
    requestAnimationFrame(() => panel.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" }));
  }, []);
  const choose = (t: "map" | "plan") => { setCue(null); setTab(t); };

  const path = localePath(locale, `/journey-planner/j/${token}`);
  const save = useCallback(async () => {
    if (!token) return;
    setBusy(true);
    try {
      await apiCall("/api/v1/journey/save", "POST", { token });
      setSaved(true);
      toast(c.saved);
    } catch (e) {
      if ((e as { status?: number }).status === 401) router.push(`${localePath(locale, "/account")}?next=${encodeURIComponent(`${path}?save=1`)}`);
      else toast(e instanceof Error && e.message ? e.message : c.failed, "error");
    } finally {
      setBusy(false);
    }
  }, [token, c, locale, path, router]);
  const savedOnce = useRef(false);
  useEffect(() => {
    if (!saveNow || savedOnce.current) return;
    savedOnce.current = true;
    history.replaceState(null, "", path);
    queueMicrotask(() => void save());
  }, [saveNow, save, path]);

  const title = j.ai?.title || put(c.title, { n: j.days.length });
  const share = async () => {
    const url = new URL(path, location.origin).href;
    try {
      if (navigator.share) return await navigator.share({ title: `Ananta Vihara · ${title}`, url });
      await navigator.clipboard.writeText(url);
      toast(c.copied);
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast(c.failed, "error");
    }
  };

  const temples = [...new Set(j.stops.flatMap((s) => s.slug ?? []))].map((s) => j.temples[s]).filter(Boolean);
  const km = j.days.reduce((a, d) => a + d.km, 0);
  const mins = j.days.reduce((a, d) => a + d.mins, 0);
  const partial = j.days.some((d) => d.partial);
  const people = j.people === 1 ? c.person : put(c.people, { n: j.people });
  const { cost } = j;
  const gap = cost.budget === null ? 0 : cost.budget - cost.total;
  // From home, the plan fixes when to arrive, so the drive says when to set out.
  const leave = j.start === "home" && j.stops[0]?.kind === "start" && j.stops[1]?.m != null && j.legs[0]?.mins ? j.stops[1].m - j.legs[0].mins : null;
  const [first, last] = [j.days[0], j.days[j.days.length - 1]];
  const fullDate = (d: string) => formatDate(d, locale, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  const wa = whatsapp && code && owner?.phone && owner.email
    ? `https://wa.me/${waDigits(whatsapp)}?text=${encodeURIComponent(planMessage({ locale, guest: { name: owner.name, phone: owner.phone, email: owner.email }, code, people: j.people, days: journeyDays(j), total: cost.total, url: token ? new URL(path, location.origin).href : undefined }))}`
    : null;
  const dayDate = (d: string) => formatDate(d, locale, { weekday: "short", day: "numeric", month: "short" });

  const strip = (
    <section className="jx__days" aria-label={c.timelineTitle}>
      <h4>{c.timelineTitle}</h4>
      <ol>{j.days.map((d, i) => (
        <li key={d.date}>
          <button type="button" aria-label={`${put(c.day, { n: i + 1 })}: ${c.showDay}`} aria-pressed={tab === "map" && day === i} onClick={() => ask({ day: i })}>
            <span className="jx__day"><b>{put(c.day, { n: i + 1 })}</b>{dayDate(d.date)}</span>
            <span className="jx__from">{put(c.from, { p: d.from })}{i === 0 && leave !== null && <> · {put(leave < 0 ? c.leaveNight : c.leave, { t: clock((leave + 1440) % 1440, locale) })}</>}</span>
            <span className="jx__road">{d.km > 0 ? `${kmText(d, locale)} · ${lasts(d.mins, locale)}` : c.noDrive}</span>
            {d.temples.length > 0 && <span className="jx__list">{d.temples.map((t, k) => <span key={k}>{t}</span>)}</span>}
            <span className="jx__row"><Coffee aria-hidden /><span><i className="sr">{c.meals}: </i>{d.meals.length ? d.meals.map((m) => `${m.m === null ? "" : `${clock(m.m, locale)} `}${m.txt}`).join(", ") : c.noMeals}</span></span>
            <span className="jx__row">{d.sleep ? <BedDouble aria-hidden /> : <House aria-hidden />}<span>{d.sleep ? put(c.sleep, { p: d.sleep }) : c.home}</span></span>
            {d.partial && <span className="jx__small">{c.partial}</span>}
          </button>
        </li>
      ))}</ol>
    </section>
  );

  return (
    <div className="jx">
      <header className="jx__head">
        {j.ai && <span className="jx__ai"><Sparkles aria-hidden />{c.aiTitle}</span>}
        <h3>{title}</h3>
        {j.ai?.summary && <p className="jx__sum">{j.ai.summary}</p>}
        {owner && (
          <dl className="jx__who">
            <div className="jx__name"><dt>{c.madeFor}</dt><dd>{owner.name}</dd></div>
            {owner.phone && <div><dt>{c.who.phone}</dt><dd>{owner.phone}</dd></div>}
            {owner.email && <div><dt>{c.who.email}</dt><dd>{owner.email}</dd></div>}
            {code && <div><dt>{c.planNo}</dt><dd>{code}</dd></div>}
            <div><dt>{c.dates}</dt><dd>{first === last ? fullDate(first.date) : `${fullDate(first.date)} – ${fullDate(last.date)}`}</dd></div>
            <div><dt>{c.starts}</dt><dd>{first.from}</dd></div>
          </dl>
        )}
        <ul className="jx__stats">
          <li><Landmark aria-hidden />{temples.length === 1 ? c.temple : put(c.temples, { n: temples.length })}</li>
          <li><MapPinned aria-hidden />{put(c.road, { n: `${Math.round(km)}${partial ? "+" : ""}` })}</li>
          <li><CarFront aria-hidden />{put(c.driving, { t: lasts(mins, locale) })}</li>
          <li><b>{put(c.about, { v: rupees(cost.total) })}</b>{people}</li>
        </ul>
        <div className="jx__acts">
          <button type="button" className="btn btn--saffron" onPointerEnter={() => void loadMap()} onFocus={() => void loadMap()} onClick={() => ask({ play: true })}><Play aria-hidden className="ic" />{c.preview}</button>
          {wa && <a className="btn btn--wa" href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden className="ic" />{c.wa}</a>}
          {token && <>
            <a className="btn btn--ghost" href={`/api/v1/journey/${token}/pdf`} download><Download aria-hidden className="ic" />{c.pdf}</a>
            <button type="button" className="btn btn--ghost" onClick={() => void share()}><Share2 aria-hidden className="ic" />{c.share}</button>
            <button type="button" className="btn btn--ghost" disabled={busy || saved} onClick={() => void save()}>{saved ? <BookmarkCheck aria-hidden className="ic" /> : <Bookmark aria-hidden className="ic" />}{saved ? c.saved : c.save}</button>
          </>}
        </div>
        {wa && <p className="jx__small jx__wa">{c.waNote}</p>}
        {j.unknownStart && <p className="jx__note">{put(c.unknown, { p: j.unknownStart })}</p>}
        {j.aiState === "busy" && <p className="jx__note">{c.busy}</p>}
      </header>

      <div className="jx__tabs" role="tablist" aria-label={c.tabs}>
        {(["map", "plan"] as const).map((t) => <button key={t} id={`jt-${t}`} type="button" role="tab" aria-selected={tab === t} aria-controls="jx-panel" tabIndex={tab === t ? 0 : -1} onClick={() => choose(t)} onKeyDown={(e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { const to = t === "map" ? "plan" : "map"; choose(to); document.getElementById(`jt-${to}`)?.focus(); } }}>{t === "map" ? c.tabMap : c.tabPlan}</button>)}
      </div>

      <div className="jx__panel" id="jx-panel" role="tabpanel" aria-labelledby={`jt-${tab}`} ref={panel}>
        {tab === "map" ? <JourneyMap journey={j} cue={cue} onDay={setDay} name={owner?.name} /> : (
          <>
            {strip}
            <div className="jx__plan">{children}</div>
            {temples.length > 0 && (
              <section className="jx__temples">
                <h4>{c.templesTitle}</h4>
                <ul>{temples.map((t) => (
                  <li key={t.slug}>
                    {t.photo ? <Image src={t.photo} alt="" width={480} height={320} sizes="(max-width: 640px) 90vw, 260px" unoptimized={!t.photo.startsWith("/")} /> : <span className="jmap__blank" aria-hidden />}
                    <div>
                      <h5><Link href={localePath(locale, `/temples/${t.slug}`)}>{t.name}</Link></h5>
                      <small>{[t.town, t.deity].filter(Boolean).join(" · ")}</small>
                      <p>{t.about || t.points.slice(0, 2).join(" ")}</p>
                      {t.why && <p className="jx__why"><Sparkles aria-hidden /><span><b>{c.why}:</b> {t.why}</span></p>}
                      {t.hours && <p className="jx__hours"><b>{c.open}</b> {t.hours}{!t.hoursVerified && <small>{c.unverified}</small>}</p>}
                      <a className="jx__link" href={directionsUrl({ lat: t.at[0], lng: t.at[1] })} target="_blank" rel="noopener noreferrer">{c.directions}</a>
                    </div>
                  </li>
                ))}</ul>
              </section>
            )}
            <div className="jx__two">
              <section className="jx__costs">
                <h4>{c.costs}</h4>
                <table>
                  <tbody>{cost.lines.map((l) => <tr key={l.key}><th scope="row">{COST_NAMES[l.key][locale]}<small>{l.how}</small></th><td>{rupees(l.amount)}</td></tr>)}</tbody>
                  <tfoot><tr><th scope="row">{put(c.total, { n: people })}<small>{j.people > 1 && put(c.each, { v: rupees(Math.round(cost.total / j.people)) })}</small></th><td>{rupees(cost.total)}</td></tr></tfoot>
                </table>
                {cost.budget !== null && <p className={`jx__budget${gap < 0 ? " is-over" : ""}`}>{put(gap < 0 ? c.over : gap > 0 ? c.under : c.exact, { v: rupees(Math.abs(gap)), b: rupees(cost.budget) })}</p>}
                {cost.room ? <p className="jx__room"><BedDouble aria-hidden /><span>{cost.room.name}{!cost.room.free && <small>{c.roomBusy}</small>}</span><Link href={localePath(locale, `/rooms/${cost.room.slug}`)}>{c.seeRoom}</Link></p> : j.start !== "stay" && <p className="jx__small">{c.noRoom}</p>}
                <p className="jx__small">{c.costNote}</p>
              </section>
              {j.ai && j.ai.tips.length > 0 && (
                <section className="jx__tips">
                  <h4>{c.tips}</h4>
                  <ul>{j.ai.tips.map((t) => <li key={t}>{t}</li>)}</ul>
                  <p className="jx__small">{c.aiNote}</p>
                </section>
              )}
            </div>
          </>
        )}
      </div>

      {tab === "map" && strip}
      <p className="jx__small jx__credit">{c.mapCredits}</p>
      <PhotoCredits label={c.credits} photos={temples.filter((t) => t.slug in TEMPLE_PHOTOS).map((t) => ({ slug: t.slug, name: t.name }))} />
    </div>
  );
}
