"use client";

import type { CostRates } from "@/lib/domain/journey";
import { useState, type FormEvent } from "react";
import type { PlannerBoard } from "@/server/console/planner";
import type { TripView } from "@/server/services/trip";
import { TripPlanner } from "@/components/trip/TripPlanner";
import { CIRCUITS, KB_KINDS, PLAN_STYLES, QUESTION_TYPES, type KbKind, type PlanStyle, type Question, type QuestionType } from "@/lib/domain/trip";
import { waDigits } from "@/lib/whatsapp-request";
import { HBars } from "./charts";
import { useDesk } from "./desk/Desk";
import { fdy, istDay, plural } from "./format";
import { Ic, type IconName } from "./Icon";
import { Field, FormFoot, Modal, Toggle, useConsole } from "./kit";
import { CardHead, PageHead, Pill } from "./view";

const TABS = { insights: "Insights", plans: "Plans log", kb: "Knowledge base", setup: "Planner setup", try: "Try the planner" } as const;
type Tab = keyof typeof TABS;
type Item = PlannerBoard["kb"][number];
const css = (v: string, i = 0) => ({ ["--c" as string]: `rgb(var(${v}))`, ["--i" as string]: i });
const GAP = { marginBottom: "1rem" };

export function PlannerPanel({ b, circuits }: { b: PlannerBoard; circuits: string }) {
  const [tab, setTab] = useState<Tab>("insights");
  return (
    <div className="avx avx-page">
      <PageHead eyebrow="Growth" title="Journey" em="planner" text="The trip planner on the website, the approved data behind it, and what guests are planning." actions={<a className="btn btn--ghost btn--sm" href={circuits}><Ic n="temple" />Circuits and saved maps</a>} />
      <div className="seg" role="group" aria-label="Journey planner" style={GAP}>{(Object.keys(TABS) as Tab[]).map((k) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}>{TABS[k]}</button>)}</div>
      {tab === "insights" && <Insights b={b} />}
      {tab === "plans" && <Plans b={b} />}
      {tab === "kb" && <Knowledge b={b} />}
      {tab === "setup" && <Setup b={b} />}
      {tab === "try" && <Try b={b} />}
    </div>
  );
}

function Insights({ b }: { b: PlannerBoard }) {
  const { run, busy } = useConsole();
  const s = b.insights;
  const tiles: [string, string, IconName, string][] = [["Plans made", String(s.n), "map", "--sandal"], ["Turned into bookings", String(s.booked), "book", "--green-s"], ["Conversion", s.n ? `${((s.booked / s.n) * 100).toFixed(1)}%` : "0%", "chart", "--blue-s"], ["Used voice note", String(s.voice), "mic", "--lotus"]];
  const bars: [string, { name: string; n: number }[], string[]][] = [["Where guests come from", s.from, ["--navy", "--slate"]], ["What they want to see", s.want, ["--saffron", "--saffron-d"]], ["How they travel", s.vehicles, ["--blue", "--green", "--maroon", "--slate"]], ["Trip length", s.days, ["--navy", "--saffron", "--green"]]];
  return (
    <>
      <div className="grid g-kpi" style={GAP}>{tiles.map(([l, v, i, c], k) => <div className="kpi" key={l} style={css(c, k)}><div className="kpi__top"><span className="kpi__label">{l}</span><span className="kpi__icon" style={css(c)}><Ic n={i} /></span></div><span className="kpi__val">{v}</span></div>)}</div>
      {!s.n ? (
        <section className="card"><div className="empty"><Ic n="map" /><p><b>No guest plans yet.</b> Every trip planned on the website appears here, with where guests come from, how they travel and what they want to see.</p></div></section>
      ) : (
        <div className="grid g-2" style={GAP}>{bars.map(([t, rows, colors]) => <section className="card" key={t}><CardHead title={t} />{rows.length ? <HBars rows={rows} colors={colors} /> : <p className="hint">Nothing yet.</p>}</section>)}</div>
      )}
      {(s.ideas.length > 0 || b.packages.length > 0) && (
        <section className="card">
          <CardHead title="Suggestions from the data" text="Send blog ideas to the SEO queue, or save package ideas for later" />
          <div className="drafts">{s.ideas.map((x, i) => {
            const done = x.kind === "blog" ? b.asked.includes(x.text) : b.packages.some((p) => p.name === x.text);
            return (
              <article className="draft" key={x.text} style={{ ["--i" as string]: i }}>
                <div><h4>{x.kind === "blog" ? "Blog" : "Package"}: “{x.text}”</h4><div className="draft__meta"><span>{x.why}</span></div></div>
                <div className="draft__acts">
                  {done ? <Pill s={x.kind === "blog" ? "In the SEO queue" : "Saved"} tone="green" /> : (
                    <button className="btn btn--saffron btn--sm" type="button" disabled={busy !== null} onClick={() => void run("planner.idea", { kind: x.kind, text: x.text, seen: s.n }, x.kind === "blog" ? "Added to SEO question inbox" : "Package idea saved")}><Ic n={x.kind === "blog" ? "spark" : "plus"} />{x.kind === "blog" ? "Send to SEO queue" : "Save package idea"}</button>
                  )}
                </div>
              </article>
            );
          })}</div>
          {b.packages.length > 0 && <><h4 className="mini-h" style={{ marginTop: "1rem" }}>Saved package ideas</h4><div className="rules">{b.packages.map((p) => <div className="rule" key={p.id}><span>{p.name}</span><button className="linkbtn" type="button" disabled={busy !== null} onClick={() => void run("planner.package-remove", { id: p.id }, "Removed")}>Remove</button></div>)}</div></>}
        </section>
      )}
    </>
  );
}

function Plans({ b }: { b: PlannerBoard }) {
  if (!b.plans.length) return <section className="card"><div className="empty"><Ic n="map" /><p>No plans yet. Trips planned on the website and your own tests are listed here.</p></div></section>;
  return (
    <section className="card">
      <div className="tbl-wrap"><table>
        <thead><tr><th>Plan</th>{b.seeGuests && <th>Guest</th>}<th>From</th><th className="num">People</th><th>Travel</th><th className="num">Days</th><th>Wants to see</th><th>Outcome</th></tr></thead>
        <tbody>{b.plans.map((p) => (
          <tr key={p.code}>
            <td><b>{p.code}</b><small>{fdy(istDay(p.at))}{p.voice ? " · voice note" : ""}</small></td>
            {b.seeGuests && <td>{p.guest ? <><b>{p.guest.name}</b><small><a href={`https://wa.me/${waDigits(p.guest.phone)}`} target="_blank" rel="noopener noreferrer" title="Open WhatsApp">{p.guest.phone}</a></small><small><a href={`mailto:${p.guest.email}`}>{p.guest.email}</a></small></> : "—"}</td>}
            <td>{p.from || "—"}</td><td className="num">{p.people}{p.elders && <small>with elders</small>}</td><td>{p.vehicle}{p.point && <small>{p.point}</small>}</td><td className="num">{p.days}</td>
            <td>{p.want.join(", ")}{p.extra.map(([l, v]) => <small key={l}>{l}: {v}</small>)}</td>
            <td>{p.staff ? <Pill s="Staff test" plain /> : <Pill s={p.outcome} tone={p.outcome === "Booked" ? "green" : p.outcome === "Enquiry" ? "saffron" : ""} />}</td>
          </tr>
        ))}</tbody>
      </table></div>
      {b.total > b.plans.length && <p className="hint">Showing the latest {b.plans.length} of {b.total}.</p>}
    </section>
  );
}

function Knowledge({ b }: { b: PlannerBoard }) {
  const { run, busy } = useConsole();
  const [form, setForm] = useState<Item | "new" | null>(null);
  const pending = b.kb.filter((k) => !k.approved).length;
  return (
    <>
      {pending > 0 && <div className="warn" style={GAP}><Ic n="alert" /><span><b>{plural(pending, "item")} need{pending === 1 ? "s" : ""} your approval.</b> The planner only uses approved items. Check timings with the temple before approving, because a wrong timing ruins a pilgrim&apos;s day.</span></div>}
      <section className="card">
        <CardHead title="Places, timings and contacts" text="Drive times are worked out from the distances you give. Check both before approving.">
          <span style={{ display: "flex", gap: "0.375rem", flexWrap: "wrap" }}>
            <button className="btn btn--ghost btn--sm" type="button" disabled={busy !== null} onClick={() => void run<{ found: number; web: boolean }>("planner.research", {}, (r) => (r.found ? `${plural(r.found, "new place")} found · waiting for your approval${r.web ? "" : " (not checked on the web)"}` : "Nothing new found this time"))}><Ic n="spark" />{busy === "planner.research" ? "Researching…" : "AI research new places"}</button>
            <button className="btn btn--saffron btn--sm" type="button" onClick={() => setForm("new")}><Ic n="plus" />Add item</button>
          </span>
        </CardHead>
        {b.kb.length === 0 ? <div className="empty"><Ic n="map" /><p>Nothing here yet. Press <b>Add item</b> to add the first temple, place or contact.</p></div> : (
          <div className="tbl-wrap"><table>
            <thead><tr><th>Item</th><th>Type</th><th>Timings / details</th><th className="num">From stay</th><th>Contact</th><th>Status</th><th><span className="sr">Actions</span></th></tr></thead>
            <tbody>{b.kb.map((k) => (
              <tr key={k.id}>
                <td><b>{k.title}</b><small>{[k.group, k.details, k.source].filter(Boolean).join(" · ")}</small></td>
                <td>{KB_KINDS[k.kind]}</td>
                <td>{k.hours || "—"}{k.hours && !k.checked && <small>From the temple page, not confirmed yet</small>}</td>
                <td className="num">{k.km !== null ? <>{k.km} km<small>{k.minutes ?? "?"} min</small></> : "—"}</td>
                <td>{k.phone ? <>{k.phone}<small>{k.consent ? "OK to share" : "No consent yet"}</small></> : "—"}</td>
                <td><Pill s={k.approved ? "Approved" : "Needs approval"} tone={k.approved ? "green" : "saffron"} /></td>
                <td><span style={{ display: "flex", gap: "0.5rem", alignItems: "center", justifyContent: "flex-end" }}>
                  <button className="linkbtn" type="button" onClick={() => setForm(k)}>Edit</button>
                  {k.approved ? <button className="linkbtn" type="button" disabled={busy !== null} onClick={() => void run("planner.unapprove", { id: k.id }, "Left out of plans until you approve it again", { key: k.id })}>Unapprove</button>
                    : <button className="btn btn--saffron btn--sm" type="button" disabled={busy !== null} onClick={() => void run("planner.approve", { id: k.id }, "Approved · the planner can use it now", { key: k.id })}>Approve</button>}
                </span></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
        <div className="form" style={{ marginTop: "1rem" }}><Field label="When to show driver, priest and vendor contacts to guests"><select value={b.contacts} disabled={busy !== null} onChange={(e) => void run("planner.contacts", { contacts: e.target.value }, "Saved")}><option value="after">Only after they book (recommended)</option><option value="always">Always in the plan (only contacts who agreed)</option></select></Field></div>
      </section>
      {form && <ItemForm k={form === "new" ? null : form} onClose={() => setForm(null)} />}
    </>
  );
}

function ItemForm({ k, onClose }: { k: Item | null; onClose: () => void }) {
  const { run, busy } = useConsole();
  const [kind, setKind] = useState<KbKind>(k?.kind ?? "temple");
  const [consent, setConsent] = useState(k?.consent ?? false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (n: string) => String(f.get(n) ?? "").trim();
    const num = (n: string) => (text(n) === "" ? null : Number(text(n)));
    const input = { kind, title: k?.linked ? k.title : text("title"), details: text("details"), opening: text("opening"), circuit: kind === "temple" ? (k?.linked ? k.circuit : text("circuit")) : "", distance: num("km"), minutes: num("minutes"), visit: num("visit") ?? 35, phone: text("phone"), consent };
    const ok = k ? await run("planner.edit", { ...input, id: k.id }, "Saved") : await run("planner.add", input, "Added · the planner can use it now");
    if (ok !== null) onClose();
  };
  const remove = async () => { if (k && (await run("planner.remove", { id: k.id }, "Deleted")) !== null) onClose(); };
  const goes = ["temple", "place", "restaurant"].includes(kind);
  return (
    <Modal open onClose={onClose} eyebrow="Journey planner" title={k ? "Edit item" : "Add item"}>
      <form className="form" onSubmit={submit}>
        <div className="form-2">
          <Field label="Type"><select name="kind" value={kind} disabled={k?.linked} onChange={(e) => setKind(e.target.value as KbKind)}>{Object.entries(KB_KINDS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="Name"><input name="title" required maxLength={160} defaultValue={k?.title} disabled={k?.linked} /></Field>
        </div>
        <Field label={goes ? "Timings" : "Timings / when to call"} hint={kind === "temple" ? (k?.linked && !k.ownHours && k.hours ? `Empty uses the temple page: ${k.hours}` : "Write them like “6 AM – 12 PM, 5 – 8:30 PM” so the planner can read them") : undefined}><input name="opening" maxLength={200} defaultValue={k?.opening} placeholder="e.g. 6 AM – 12 PM, 5 – 8:30 PM" /></Field>
        <Field label="Details"><input name="details" maxLength={300} defaultValue={k?.details} placeholder={kind === "driver" ? "e.g. Innova · 7 seats" : "e.g. Veg meals · Alwarthirunagari"} /></Field>
        {kind === "temple" && !k?.linked && <Field label="Group" hint="Which “Want to see” answer brings this temple in"><select name="circuit" defaultValue={k?.circuit || "other"}>{Object.entries(CIRCUITS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>}
        <div className="form-2">
          <Field label="Distance from stay (km)"><input name="km" type="number" step="0.1" min="0" max="999" defaultValue={k?.km ?? ""} /></Field>
          <Field label="Contact number"><input name="phone" type="tel" maxLength={20} defaultValue={k?.phone} /></Field>
        </div>
        {goes && <div className="form-2"><Field label="Drive time (min)" hint="Empty: about 2 min per km"><input name="minutes" type="number" min="0" max="600" defaultValue={k?.minutes ?? ""} /></Field><Field label="Visit time (min)"><input name="visit" type="number" min="5" max="480" defaultValue={k?.visit ?? 35} /></Field></div>}
        <Toggle checked={consent} onChange={setConsent}>This person agreed to share their number with guests</Toggle>
        <FormFoot onCancel={onClose} submit={k ? "Save" : "Add (approved)"} busy={busy !== null} />
        {k && !k.linked && <button className="linkbtn" type="button" disabled={busy !== null} style={{ color: "rgb(var(--red))", justifySelf: "start" }} onClick={() => void remove()}>Delete this item</button>}
      </form>
    </Modal>
  );
}

const RATES: [keyof CostRates, string][] = [["cab_km", "Cab, ₹ per km (up to 4 people)"], ["van_km", "Van, ₹ per km (5 or more)"], ["driver_day", "Driver allowance, ₹ per day"], ["fuel_km", "Guest's own car, fuel ₹ per km"], ["food_day", "Food, ₹ per person per day"]];

function Costs({ b }: { b: PlannerBoard }) {
  const { run, busy } = useConsole();
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void run("planner.costs", Object.fromEntries(RATES.map(([k]) => [k, Number(f.get(k))])), "Cost rates saved");
  };
  return (
    <section className="card">
      <CardHead title="Cost estimate" text="Used for the estimated trip cost guests see. Room prices come from Rooms and pricing." />
      <form className="form" onSubmit={save}>
        <div className="jq-grid">{RATES.map(([k, label]) => <Field key={k} label={label}><input name={k} type="number" min={k === "driver_day" || k === "food_day" ? 0 : 1} max={k.endsWith("_day") ? 10000 : k === "fuel_km" ? 100 : 500} step="0.5" required defaultValue={b.costs[k]} /></Field>)}</div>
        <button className="btn btn--saffron" type="submit" disabled={busy !== null}>Save rates</button>
      </form>
    </section>
  );
}

function Setup({ b }: { b: PlannerBoard }) {
  const { run, busy } = useConsole();
  const [edit, setEdit] = useState<Question | "new" | null>(null);
  const [drop, setDrop] = useState<string | null>(null);
  const label = (k: string) => b.questions.find((q) => q.key === k)?.label ?? k;
  const sources: [keyof PlannerBoard["sources"], string, string][] = [["inputs", "Your inputs", "Places, timings and contacts you added to the Knowledge base"], ["db", "Database", "Live room availability and your booking data"], ["web", "Internet research", "Places the AI found online, only after you approve them"]];
  return (
    <div className="grid g-12" style={GAP}>
      <section className="card card--sandal">
        <CardHead title="Answer from" text="Which data the planner may use" />
        <div className="form">
          {sources.map(([k, t, d]) => <label className="toggle toggle--top" key={k}><input type="checkbox" checked={b.sources[k]} disabled={busy !== null} onChange={(e) => void run("planner.source", { key: k, on: e.target.checked }, "Saved")} /><span /><em className="tg-text"><b>{t}</b><small className="hint">{d}</small></em></label>)}
          <Field label="Default plan style" hint="Guests can still switch style on their plan."><select value={b.style} disabled={busy !== null} onChange={(e) => void run("planner.style", { style: e.target.value }, `Default style: ${PLAN_STYLES[e.target.value as PlanStyle]}`)}>{Object.entries(PLAN_STYLES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        </div>
      </section>
      <section className="card">
        <CardHead title="Questions the planner asks" text="Reorder, edit, or show a question only after a certain answer"><button className="btn btn--saffron btn--sm" type="button" onClick={() => setEdit("new")}><Ic n="plus" />Add question</button></CardHead>
        <ol className="jqlist">{b.questions.map((q, i) => (
          <li key={q.key}>
            <span className="jqlist__n">{i + 1}</span>
            <div><b>{q.label}</b><small>{QUESTION_TYPES[q.type]}{q.options.length > 0 && ` · ${q.options.join(" / ")}`}{q.showIf && <> · <span className="cond">only when “{label(q.showIf.q)}” {q.showIf.op === "not" ? "is not" : "is"} {q.showIf.v === "true" ? "yes" : q.showIf.v === "false" ? "no" : q.showIf.v}</span></>}{q.required && " · required"}{q.system && " · used in planning"}</small></div>
            <span className="jqlist__acts">
              <button className="pbtn" type="button" disabled={i === 0 || busy !== null} aria-label={`Move “${q.label}” up`} onClick={() => void run("planner.question-move", { key: q.key, by: -1 })}>↑</button>
              <button className="pbtn" type="button" disabled={i === b.questions.length - 1 || busy !== null} aria-label={`Move “${q.label}” down`} onClick={() => void run("planner.question-move", { key: q.key, by: 1 })}>↓</button>
              <button className="btn btn--ghost btn--sm" type="button" onClick={() => setEdit(q)}>Edit</button>
              {!q.system && <button className="btn btn--danger btn--sm" type="button" disabled={busy !== null} onBlur={() => setDrop(null)} onClick={() => (drop === q.key ? void run("planner.question-delete", { key: q.key }, "Question deleted") : setDrop(q.key))}>{drop === q.key ? "Confirm" : "Delete"}</button>}
            </span>
          </li>
        ))}</ol>
        <p className="hint">Questions marked “used in planning” drive the itinerary, so they can be renamed and reordered but not deleted. Answers to your own questions are saved in the Plans log and shown on the plan.</p>
      </section>
      <Costs b={b} />
      {edit && <QuestionForm q={edit === "new" ? null : edit} all={b.questions} onClose={() => setEdit(null)} />}
    </div>
  );
}

function QuestionForm({ q, all, onClose }: { q: Question | null; all: Question[]; onClose: () => void }) {
  const { run, busy } = useConsole();
  const [type, setType] = useState<QuestionType>(q?.type ?? "text");
  const [parent, setParent] = useState(q?.showIf?.q ?? "");
  const [required, setRequired] = useState(q?.required ?? false);
  const conds = all.filter((x) => (x.type === "select" || x.type === "toggle") && x.key !== q?.key);
  const from = conds.find((x) => x.key === parent);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (n: string) => String(f.get(n) ?? "").trim();
    const ok = await run("planner.question", {
      key: q?.key, label: text("label"), type, options: text("options").split(",").map((s) => s.trim()).filter(Boolean), required,
      showIf: parent && from ? { q: parent, op: text("cop"), v: text("cv") } : null,
    }, "Saved");
    if (ok !== null) onClose();
  };
  return (
    <Modal open onClose={onClose} eyebrow="Planner setup" title={q ? "Edit question" : "Add question"}>
      <form className="form" onSubmit={submit}>
        <Field label="Question"><input name="label" required maxLength={140} defaultValue={q?.label} placeholder="e.g. Any special pooja you want to book?" /></Field>
        <div className="form-2">
          <Field label="Answer type"><select value={type} disabled={q?.system} onChange={(e) => setType(e.target.value as QuestionType)}>{Object.entries(QUESTION_TYPES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="Options (dropdown only)"><input name="options" disabled={type !== "select"} defaultValue={q?.options.join(", ")} placeholder="Comma separated" /></Field>
        </div>
        <Toggle checked={required} onChange={setRequired}>Required</Toggle>
        <div className="field">
          <label htmlFor="cq">Show only when</label>
          <div className="adv">
            <select id="cq" value={parent} onChange={(e) => setParent(e.target.value)}><option value="">Always show</option>{conds.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select>
            <select name="cop" aria-label="Condition" disabled={!from} defaultValue={q?.showIf?.op ?? "is"} style={{ flex: "0 0 5.625rem" }}><option value="is">is</option><option value="not">is not</option></select>
            <select name="cv" key={parent} aria-label="Answer" disabled={!from} defaultValue={q?.showIf?.v}>{from ? (from.type === "toggle" ? [["true", "Yes"], ["false", "No"]] : from.options.map((o) => [o, o])).map(([v, l]) => <option key={v} value={v}>{l}</option>) : <option value="">—</option>}</select>
          </div>
        </div>
        <FormFoot onCancel={onClose} submit="Save" busy={busy !== null} />
      </form>
    </Modal>
  );
}

function Try({ b }: { b: PlannerBoard }) {
  const { run } = useConsole();
  const desk = useDesk();
  return (
    <TripPlanner questions={b.questions} style={b.style} today={b.today} photos={b.photos} heading={{ title: "Guest's view", text: "Built from the questions in Planner setup. Tests are marked “Staff test” in the Plans log." }}
      send={(input) => run<TripView>("planner.try", input, undefined, { refresh: false })} onBook={(s) => desk.newBooking({ checkIn: s.checkIn, checkOut: s.checkOut })} />
  );
}
