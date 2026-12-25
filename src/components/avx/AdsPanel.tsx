"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { AdPlatform, AdsBoard, AllAdsBoard } from "@/server/console/ads";
import type { AdTotals } from "@/lib/domain/ads";
import { rangeLabel, type DateRange } from "@/lib/domain/range";
import { BarLine, HBars, count, inrK } from "./charts";
import { inr, plural, when } from "./format";
import { Ic, type IconName } from "./Icon";
import { Toggle, useConsole } from "./kit";
import { RangeBar } from "./RangeBar";
import { CardHead, PageHead, Pill } from "./view";

const GAP = { marginBottom: "1rem" };
const per = (a: number, b: number) => (b ? inr(Math.round(a / b)) : "—");
const back = (t: AdTotals) => (t.spend ? `${(t.revenue / t.spend).toFixed(1)}×` : "—");

function Head({ em, title, text, range, today, children }: { em: string; title: string; text: string; range: DateRange; today: string; children?: ReactNode }) {
  return (
    <>
      <PageHead eyebrow="Ads" title={title} em={em} text={text} actions={<Link className="btn btn--ghost btn--sm" href="/admin/leads"><Ic n="funnel" />Leads pipeline</Link>} />
      <div className="toolbar">
        <div className="toolbar__btns"><Pill s={`Showing ${rangeLabel(range)}`} plain />{children}</div>
        <RangeBar key={`${range.preset}${range.from}${range.to}`} range={range} today={today} />
      </div>
    </>
  );
}

function Tiles({ t, p }: { t: AdTotals; p?: AdPlatform }) {
  const google = p === "google";
  const tiles: [string, ReactNode, IconName, string, string?][] = [
    ["Amount spent", inr(Math.round(t.spend)), "rupee", "--saffron-s"],
    [google ? "Impressions" : "Reach", count(google ? t.impressions : t.reach), "eye", "--mist", google ? undefined : "Daily reach added up, so one person can count on several days"],
    ["Clicks", count(t.clicks), "link", "--sandal"], ["CTR", `${(t.impressions ? (t.clicks / t.impressions) * 100 : 0).toFixed(2)}%`, "chart", "--blue-s"],
    ["Leads", count(t.leads), "users", "--lotus"], ["Cost per lead", t.leads ? per(t.spend, t.leads) : inr(0), "card", "--saffron-s"],
    ["Bookings from ads", count(t.bookings), "book", "--green-s", "Confirmed bookings from an ad click or an ad lead"], ["Revenue per ₹1 spent", t.spend ? `₹${(t.revenue / t.spend).toFixed(2)}` : "₹0", "star", "--green-s"],
  ];
  return <div className="grid g-kpi" style={GAP}>{tiles.map(([l, v, i, c, tip], k) => <div className="kpi" key={l} title={tip} style={{ ["--i" as string]: k }}><div className="kpi__top"><span className="kpi__label">{l}</span><span className="kpi__icon" style={{ ["--c" as string]: `rgb(var(${c}))` }}><Ic n={i} /></span></div><span className="kpi__val">{v}</span></div>)}</div>;
}

function Connect({ name, logo, text }: { name: string; logo: IconName; text: string }) {
  return (
    <div className="card card--navy conn" style={GAP}>
      <div style={{ display: "flex", gap: "0.875rem", alignItems: "center" }}><span className="kpi__icon" style={{ ["--c" as string]: "rgb(var(--saffron))" }}><Ic n={logo} /></span><div><h3>{name} · not connected</h3><p>{text}</p></div></div>
      <Link className="btn btn--saffron btn--sm" href="/admin/settings#integrations">Connect</Link>
    </div>
  );
}

export function AllAdsPanel({ b, range, today }: { b: AllAdsBoard; range: DateRange; today: string }) {
  const off = [!b.connected.meta && "Meta Ads", !b.connected.google && "Google Ads"].filter(Boolean).join(" and ");
  const rows: [string, AdTotals][] = [["Meta Ads", b.meta], ["Google Ads", b.google], ["Total", b.all]];
  return (
    <div className="avx avx-page">
      <Head title="All" em="ads" text="Meta and Google side by side. What matters most: cost per booking and revenue per rupee." range={range} today={today} />
      {off && <p className="info" style={GAP}><Ic n="info" /><span><b>{off} not connected yet.</b> Spend and clicks stay at zero until then. Leads and bookings below are your own records. <Link className="linkbtn" href="/admin/settings#integrations">See the steps</Link></span></p>}
      <Tiles t={b.all} />
      <div className="grid g-21">
        <section className="card">
          <CardHead title="Meta vs Google" text={rangeLabel(range)} />
          <div className="tbl-wrap tbl--tight"><table>
            <thead><tr><th>Platform</th><th className="num">Spend</th><th className="num">Leads</th><th className="num">Cost / lead</th><th className="num">Bookings</th><th className="num">Cost / booking</th><th className="num">Revenue</th><th className="num">Revenue / ₹1</th></tr></thead>
            <tbody>{rows.map(([n, t]) => <tr key={n}><td><b>{n}</b></td><td className="num">{inr(Math.round(t.spend))}</td><td className="num">{count(t.leads)}</td><td className="num">{per(t.spend, t.leads)}</td><td className="num"><b>{count(t.bookings)}</b></td><td className="num">{per(t.spend, t.bookings)}</td><td className="num">{inrK(t.revenue)}</td><td className="num"><b>{back(t)}</b></td></tr>)}</tbody>
          </table></div>
        </section>
        <section className="card">
          <CardHead title="Leads by source" text="All time in pipeline" />
          {b.leads.length ? <HBars rows={b.leads} colors={["--blue", "--green", "--saffron", "--slate"]} /> : <p className="empty">No leads yet.</p>}
        </section>
      </div>
    </div>
  );
}

const COPY = {
  meta: {
    title: "Meta", text: "Facebook and Instagram campaigns. Lead-form leads go straight into the Leads pipeline.", name: "Meta Ads", connect: "Connecting needs a Meta app with lead access permission and your Page linked. Business verification may be required.",
    back: "Bookings sent back to Meta", api: "Conversions API", toggle: "Report confirmed bookings to Meta", hint: "Meta then shows the ads to people who actually book, not just people who click. Only bookings that came from a Meta ad are sent, with the guest's email and phone scrambled (hashed) first. Leads are pulled in as they arrive, because Meta keeps form leads for only 90 days.",
  },
  google: {
    title: "Google", text: "Search and Performance Max campaigns, the actual words people searched, and calls.", name: "Google Ads", connect: "Connecting needs a Google Ads Manager account and an approved API developer token. Some figures update a few hours late.",
    back: "Bookings sent back to Google", api: "Offline conversion import", toggle: "Report confirmed bookings to Google Ads", hint: "The website saves Google's click ID with each booking, so Google learns which searches bring real guests. No guest details are sent.",
  },
} as const;

export function AdsPanel({ p, b, range, today }: { p: AdPlatform; b: AdsBoard; range: DateRange; today: string }) {
  const { run, busy } = useConsole();
  const [sure, setSure] = useState<string | null>(null);
  const c = COPY[p];
  const campaigns = (
    <section className="card">
      <CardHead title="Campaigns" />
      {b.campaigns.length ? (
        <div className="tbl-wrap"><table>
          <thead><tr><th>Campaign</th><th>Status</th><th className="num">Spend</th><th className="num">Clicks</th><th className="num">Leads</th><th className="num">Cost / lead</th><th className="num">Bookings</th><th className="num">Revenue</th></tr></thead>
          <tbody>{b.campaigns.map((x) => <tr key={x.id}><td><b>{x.name}</b><small>{x.objective}</small></td><td>{x.active ? <Pill s="Active" tone="green" /> : <Pill s="Paused" />}</td><td className="num">{inr(Math.round(x.t.spend))}</td><td className="num">{count(x.t.clicks)}</td><td className="num"><b>{count(x.t.leads)}</b></td><td className="num">{per(x.t.spend, x.t.leads)}</td><td className="num"><b>{count(x.t.bookings)}</b></td><td className="num">{inrK(x.t.revenue)}</td></tr>)}</tbody>
        </table></div>
      ) : <p className="empty">{b.connected ? "No campaigns ran in these dates. Press Refresh to pull the latest." : `Your campaigns appear here once ${c.name} is connected.`}</p>}
    </section>
  );
  return (
    <div className="avx avx-page">
      <Head title={c.title} em="Ads" text={c.text} range={range} today={today}>
        {b.connected && <button className="btn btn--ghost btn--sm" type="button" disabled={busy !== null} title={b.synced ? `Last updated ${when(b.synced)}` : "Never updated"} onClick={() => void run(`ads.sync-${p}`, { from: range.from, to: range.to }, "Updated")}><Ic n="refresh" />{busy === `ads.sync-${p}` ? "Refreshing…" : "Refresh"}</button>}
      </Head>
      {!b.connected && <Connect name={c.name} logo={p} text={c.connect} />}
      <Tiles t={b.total} p={p} />
      <div className="grid g-21" style={GAP}>
        <section className="card">
          <CardHead title="Spend & leads" text="Bars: spend · line: leads" />
          <BarLine data={b.series.map((s) => ({ label: s.label, bar: s.spend, line: s.leads }))} label={`${c.title} spend and leads, ${rangeLabel(range)}`} barName="Spend" lineName="Leads" />
        </section>
        <section className="card card--sandal">
          <CardHead title={c.back} text={c.api} />
          <Toggle checked={b.report.on} disabled={busy !== null} onChange={(on) => void run(`ads.report-${p}`, { on }, on ? "Bookings will be reported back" : "Reporting off")}>{c.toggle}</Toggle>
          <p className="hint" style={{ marginTop: "0.625rem" }}>{c.hint}</p>
          {b.report.on && <p className="hint">{plural(b.report.sent, "booking")} reported so far.</p>}
          {!b.leadsReady && <p className="hint">Lead forms are not linked yet, so new form leads don&apos;t arrive by themselves. <Link className="linkbtn" href="/admin/settings#integrations">See the steps</Link></p>}
        </section>
      </div>
      {p === "meta" ? campaigns : (
        <div className="grid g-2">
          {campaigns}
          <section className="card">
            <CardHead title="Search terms" text="What people typed before clicking" />
            {b.terms.length ? (
              <div className="tbl-wrap"><table>
                <thead><tr><th>Search term</th><th className="num">Impr.</th><th className="num">Clicks</th><th className="num">Bookings</th><th><span className="sr">Actions</span></th></tr></thead>
                <tbody>{b.terms.map((t) => (
                  <tr key={t.term}>
                    <td><b>{t.term}</b></td><td className="num">{count(t.impressions)}</td><td className="num">{count(t.clicks)}</td><td className="num"><b>{count(t.bookings)}</b></td>
                    <td>{t.negative ? <Pill s="Blocked" plain /> : t.bookings === 0 && t.clicks > 10 ? (
                      <button className="btn btn--danger btn--sm" type="button" disabled={busy !== null} title="Stop showing ads for this exact search" onBlur={() => setSure(null)} onClick={() => (sure === t.term ? void run<{ campaigns: number }>("ads.negative", { term: t.term }, (r) => `Ads no longer show for “${t.term}” in ${plural(r.campaigns, "campaign")}`) : setSure(t.term))}>{sure === t.term ? "Confirm" : "Add as negative"}</button>
                    ) : t.watched ? <Pill s="On SEO list" plain /> : t.bookings >= 3 ? <button className="linkbtn" type="button" disabled={busy !== null} onClick={() => void run("ads.watch", { term: t.term }, "Added to SEO keyword watchlist")}>Add to SEO</button> : null}</td>
                  </tr>
                ))}</tbody>
              </table></div>
            ) : <p className="empty">{b.connected ? "No searches with clicks in these dates." : "The searches that bring people here appear once Google Ads is connected."}</p>}
          </section>
        </div>
      )}
    </div>
  );
}
