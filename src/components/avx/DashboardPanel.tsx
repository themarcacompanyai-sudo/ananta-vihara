"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import type { AnalyticsBoard } from "@/server/console/analytics";
import { rangeLabel, type DateRange } from "@/lib/domain/range";
import { Ic, type IconName } from "./Icon";
import { CardHead, PageHead, Pill } from "./view";
import { BarLine, Delta, Donut, Gauge, HBars, count, inrK } from "./charts";
import { VisitsCard } from "./VisitsCard";
import { RangeBar } from "./RangeBar";
import { fdy, inr, istDay, plural } from "./format";
import { useDesk } from "./desk/Desk";

const pct = (a: number, b: number, d = 0) => (b ? ((a / b) * 100).toFixed(d) : "0");

export function DashboardPanel({ b, range, today, canSeo }: { b: AnalyticsBoard; range: DateRange; today: string; canSeo: boolean }) {
  const { newBooking, can } = useDesk();
  const label = rangeLabel(range);
  const fixes = b.ai.checks.filter((c) => c.state !== "ok").length;
  const kpis: [string, ReactNode, ReactNode, IconName, string][] = [
    ["Revenue", inr(Math.round(b.now.rev)), <Delta key="d" now={b.now.rev} before={b.before.rev} days={b.days} />, "rupee", "--saffron-s"],
    ["Room nights sold", <>{count(b.now.nights)}<small> nights</small></>, <Delta key="d" now={b.now.nights} before={b.before.nights} days={b.days} />, "chart", "--sandal"],
    ["Occupancy", `${b.now.occ.toFixed(1)}%`, <Delta key="d" now={b.now.occ} before={b.before.occ} days={b.days} />, "bed", "--mist"],
    ["Confirmed bookings", count(b.now.count), <Delta key="d" now={b.now.count} before={b.before.count} days={b.days} />, "book", "--green-s"],
    ["Avg booking value", inr(Math.round(b.now.abv)), <Pill key="p" s="incl. GST" plain />, "card", "--lotus"],
    ["AI readiness score", <>{b.ai.score}<small>/100</small></>, fixes ? <Pill key="p" s={`${plural(fixes, "fix", "fixes")} pending`} tone="saffron" /> : <Pill key="p" s="All done" tone="green" />, "bot", "--blue-s"],
  ];
  const f = b.funnel;
  const steps: [string, number, string][] = [["Page views", f.views, "--mist"], ["Booking pop-up started", f.started, "--saffron-s"], ["Enquiry sent or paid online", f.sent, "--lotus"], ["Confirmed reservations", f.confirmed, "--green-s"]];
  const best = b.landing.filter((l) => l.started).sort((x, y) => y.started / y.n - x.started / x.n)[0];
  const visitors = b.channels.reduce((a, c) => a + c.n, 0);
  const crawls = b.crawlers.reduce((a, c) => a + c.hits, 0);
  return (
    <div className="avx avx-page">
      <PageHead eyebrow="Overview" title="Business" em="analytics" text={<>Showing <b>{label}</b>. % changes compare with the previous {plural(b.days, "day")}.</>} />
      <div className="toolbar">
        <div className="toolbar__btns">
          <Link className="btn btn--ghost btn--sm" href="/admin/reservations"><Ic n="book" />View bookings</Link>
          {can.manage && <button className="btn btn--saffron btn--sm" type="button" onClick={() => newBooking()}><Ic n="plus" />New booking</button>}
        </div>
        <RangeBar key={`${range.preset}${range.from}${range.to}`} range={range} today={today} />
      </div>
      <div className="grid g-kpi" style={{ marginBottom: "1rem" }}>
        {kpis.map(([l, v, d, i, c]) => <div className="kpi" key={l}><div className="kpi__top"><span className="kpi__label">{l}</span><span className="kpi__icon" style={{ ["--c" as string]: `rgb(var(${c}))` }}><Ic n={i} /></span></div><span className="kpi__val">{v}</span>{d}</div>)}
      </div>
      <div className="grid g-21" style={{ marginBottom: "1rem" }}>
        <section className="card">
          <CardHead title="Revenue & occupancy" text={`${b.daily ? "By day" : "By month"} · bars: room revenue (excl. GST) · line: occupancy`}><div className="legend"><span><i style={{ ["--c" as string]: "rgb(var(--navy))" }} />Revenue</span><span><i style={{ ["--c" as string]: "rgb(var(--saffron-d))" }} />Occupancy</span></div></CardHead>
          <BarLine data={b.series} percent label={`Revenue and occupancy, ${label}`} barName="Revenue" lineName="Occupancy" />
        </section>
        <section className="card">
          <CardHead title="Website conversion funnel" text={label} />
          <h4 className="mini-h">Where visitors land</h4>
          {b.landing.length ? (
            <div className="entry">{b.landing.map((l, i) => <div className="entry__row" key={l.name}><span>{l.name}</span><span className="entry__track"><span className="entry__fill" style={{ width: `${(l.n / b.landing[0].n) * 100}%`, ["--i" as string]: i }} /></span><b>{count(l.n)}</b><em title="Visits that opened the booking pop-up">{pct(l.started, l.n, 1)}% book</em></div>)}</div>
          ) : <p className="empty">No website visits in this range.</p>}
          <h4 className="mini-h">Funnel</h4>
          <div className="funnel">{steps.map(([n, v, c], i) => <div className="funnel__row" key={n}><span className="funnel__name">{n}</span><span className="funnel__track"><span className="funnel__fill" style={{ ["--c" as string]: `rgb(var(${c}))`, width: `${Math.min(100, Math.max(f.views ? (v / f.views) * 100 : 0, 0.6))}%`, ["--i" as string]: i }} /></span><b>{count(v)}</b><em>{i > 0 && `${pct(v, steps[i - 1][1])}%`}</em></div>)}</div>
          <p style={{ margin: ".875rem 0 0", fontSize: ".8125rem", color: "rgb(var(--muted))" }}>{pct(f.confirmed, visitors, 2)}% of visits become a booking · {f.paid} paid online, {f.confirmed - f.paid} via enquiry.{best && <> Best landing page: <b>{best.name}</b>.</>}</p>
        </section>
      </div>
      <VisitsCard key={label} days={b.visits.days} pages={b.visits.pages} label={label} />
      <div className="grid g-2" style={{ marginBottom: "1rem" }}>
        <section className="card">
          <CardHead title="Visitor channels" text={<>Where visitors come from · <span className="live"><i />{f.live} on site now</span></>} />
          {visitors ? <Donut parts={b.channels} /> : <p className="empty">No website visits in this range.</p>}
        </section>
        <section className="card">
          <CardHead title="Booking sources" text={`Confirmed bookings · ${label} · ${plural(f.enquiries, "new enquiry", "new enquiries")}`} />
          {b.sources.length ? <HBars rows={b.sources} colors={["--navy", "--slate", "--saffron", "--green", "--maroon", "--blue"]} /> : <p className="empty">No confirmed bookings in this range.</p>}
          <p className="info" style={{ marginTop: "1rem" }}><Ic n="info" /><span>&quot;Website (paid)&quot; = paid the advance in the pop-up. &quot;Website enquiry&quot; = sent a request. &quot;Manual link&quot; = a booking link you shared.</span></p>
        </section>
      </div>
      <div className="grid g-2" style={{ marginBottom: "1rem" }}>
        <section className="card">
          <CardHead title="AI crawler visits" text={`${label} · counted by the website`}><Delta now={crawls} before={b.crawlersBefore} days={b.days} /></CardHead>
          {b.crawlers.length ? <HBars rows={b.crawlers.map((c) => ({ name: c.bot, n: c.hits }))} colors={["--slate"]} /> : <p className="empty">No crawler visits recorded yet. They start once the site is open to search engines.</p>}
        </section>
        <section className="card">
          <CardHead title="AI readiness score" text="How easily AI assistants can read and recommend you">{canSeo && <Link className="btn btn--ghost btn--sm" href="/admin/seo#readiness">Improve</Link>}</CardHead>
          <div className="gauge-wrap"><Gauge value={b.ai.score} /><ul className="check">{b.ai.checks.slice(0, 6).map((c) => <li className={c.state} key={c.text}><i><Ic n={c.state === "ok" ? "check" : c.state === "no" ? "x" : "alert"} /></i>{c.text}</li>)}</ul></div>
        </section>
      </div>
      <div className="grid g-21">
        <section className="card">
          <CardHead title="Accommodation performance" text={label} />
          <div className="tbl-wrap">
            <table>
              <thead><tr><th>Room</th><th className="num">Page views</th><th className="num">Pop-up starts</th><th className="num">Confirmed</th><th className="num">Conversion</th><th className="num">Booking value</th><th className="num">ADR</th><th className="num">Occupancy</th></tr></thead>
              <tbody>{b.rooms.map((r) => <tr key={r.id}><td><b>{r.name}</b><small>{inr(r.rate)} / night</small></td><td className="num">{count(r.views)}</td><td className="num">{count(r.starts)}</td><td className="num"><b>{r.confirmed}</b></td><td className="num">{r.views ? `${pct(r.confirmed, r.views, 1)}%` : "—"}</td><td className="num"><b>{inrK(r.value)}</b></td><td className="num">{r.adr ? inr(Math.round(r.adr)) : "—"}</td><td className="num">{r.occ.toFixed(0)}%</td></tr>)}</tbody>
            </table>
          </div>
        </section>
        <section className="card">
          <CardHead title="Recent articles" text="Views · visits from AI assistants">{canSeo && <Link className="btn btn--ghost btn--sm" href="/admin/seo">All</Link>}</CardHead>
          {b.articles.length ? <ul className="timeline">{b.articles.map((a) => <li key={a.id}><span className="tl__ic" style={{ ["--c" as string]: "rgb(var(--saffron-s))" }}><Ic n="log" /></span><div><b>{a.title}</b><small>{fdy(istDay(a.at))} · {plural(a.ai, "AI visit")}</small></div><time>{count(a.views)} views</time></li>)}</ul> : <p className="empty">No articles published yet.</p>}
        </section>
      </div>
    </div>
  );
}
