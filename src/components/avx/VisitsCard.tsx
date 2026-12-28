"use client";

import { useState } from "react";
import type { VisitDay, VisitPage } from "@/server/console/visits";
import { formatDate } from "@/lib/dates";
import { HBars, count } from "./charts";
import { plural } from "./format";
import { CardHead } from "./view";

const FIRST = 14;

const PageName = ({ p }: { p: VisitPage }) => (
  <>
    {p.path.includes("…") ? p.name : <a href={p.path} target="_blank" rel="noopener">{p.name}</a>}
    {p.tamil > 0 && <small className="visit__ta">{p.tamil === p.n ? "in Tamil" : `${count(p.tamil)} in Tamil`}</small>}
  </>
);
const pageRows = (l: VisitPage[]) => l.map((p) => ({ name: <PageName p={p} />, n: p.n }));

/** Visits day by day: open a date to see how people came and which pages they looked at. */
export function VisitsCard({ days, pages, label }: { days: VisitDay[]; pages: VisitPage[]; label: string }) {
  const [all, setAll] = useState(false);
  const most = Math.max(...days.map((d) => d.visitors), 1);
  return (
    <div className="grid g-21" style={{ marginBottom: "1rem" }} id="visits">
      <section className="card">
        <CardHead title="Visitors by date" text={`${label} · open a date to see how people came and which pages they viewed`} />
        {days.length ? (
          <>
            <div className="visit__cols" aria-hidden><span>Date</span><span>Visitors</span><span>Page views</span><span>How most came</span></div>
            {(all ? days : days.slice(0, FIRST)).map((d, i) => (
              <details className="visit" key={d.day} open={i === 0}>
                <summary>
                  <b>{formatDate(d.day, "en", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</b>
                  <span className="visit__bar"><i style={{ width: `${(d.visitors / most) * 100}%` }} /><b>{count(d.visitors)}</b><span className="sr"> visitors</span></span>
                  <span>{count(d.views)}<span className="visit__unit"> page views</span></span>
                  <span className="visit__top">{d.channels.slice(0, 2).map((c) => `${c.name} ${count(c.n)}`).join(" · ") || "Not known"}</span>
                </summary>
                <div className="visit__body">
                  <div>
                    <h4 className="mini-h">How they came</h4>
                    {d.channels.length ? <HBars rows={d.channels} colors={["--saffron-d"]} /> : <p className="empty">Not known for this day.</p>}
                  </div>
                  <div>
                    <h4 className="mini-h">Pages they viewed</h4>
                    <HBars rows={pageRows(d.pages)} colors={["--navy"]} />
                    {d.otherPages > 0 && <p className="visit__more">and {plural(d.otherPages, "more page")}</p>}
                  </div>
                </div>
              </details>
            ))}
            {days.length > FIRST && <button className="linkbtn" type="button" onClick={() => setAll(!all)}>{all ? "Show fewer dates" : `Show ${plural(days.length - FIRST, "earlier date")}`}</button>}
          </>
        ) : <p className="empty">No website visits in this range.</p>}
        <p className="visit__more">Dates without visits are left out. &quot;Direct&quot; means the address was typed, saved, or opened from an app that doesn&apos;t say where the link was, as WhatsApp often does.</p>
      </section>
      <section className="card">
        <CardHead title="Most viewed pages" text={`Page views · ${label}`} />
        {pages.length ? <HBars rows={pageRows(pages)} colors={["--navy"]} /> : <p className="empty">No website visits in this range.</p>}
      </section>
    </div>
  );
}
