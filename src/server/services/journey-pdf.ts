import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import * as fontkit from "fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { COST_NAMES, JCOPY, put, rupees } from "@/components/journey/copy";
import { formatDate } from "@/lib/dates";
import { env } from "../env";
import { clock, lasts } from "@/lib/domain/trip";
import type { SavedJourney } from "./journey";

const NAVY = rgb(0.118, 0.161, 0.239);
const SAFFRON = rgb(0.72, 0.384, 0.039);
const MUTED = rgb(0.36, 0.4, 0.46);
const RULE = rgb(0.85, 0.83, 0.79);
const [W, H, X, FOOT] = [595, 842, 48, 62];

/** Noto Sans Tamil (SIL Open Font License) covers both languages and the rupee sign. */
const fonts = () => Promise.all([
  readFile(path.join(process.cwd(), "src/server/data/fonts/NotoSansTamil-Regular.ttf")),
  readFile(path.join(process.cwd(), "src/server/data/fonts/NotoSansTamil-Bold.ttf")),
]);

/**
 * pdf-lib was written for an older fontkit whose subsets stream. Subsetting matters here beyond file size: it is
 * the only mode in which pdf-lib records the widths of joined Tamil letters.
 */
const shaper = {
  create(data: Buffer, name?: string) {
    const f = fontkit.create(data, name) as fontkit.Font;
    const make = f.createSubset.bind(f);
    f.createSubset = () => {
      const s = make();
      return Object.assign(s, { encodeStream: () => Readable.from([Buffer.from(s.encode())]) });
    };
    return f;
  },
};

/** The itinerary to print: each day with its drives, the temples, the costs and the AI's tips. */
export async function renderJourneyPdf({ plan, journey: j, code, name }: SavedJourney): Promise<Uint8Array> {
  const { locale } = j;
  const c = JCOPY[locale];
  const ta = locale === "ta";
  const doc = await PDFDocument.create();
  doc.registerFontkit(shaper as unknown as Parameters<PDFDocument["registerFontkit"]>[0]);
  const [regular, bold] = await Promise.all((await fonts()).map((f) => doc.embedFont(f, { subset: true })));
  const title = j.ai?.title || put(c.title, { n: j.days.length });
  doc.setTitle(`Ananta Vihara · ${title}`);
  doc.setLanguage(locale);

  let page: PDFPage = doc.addPage([W, H]);
  let y = H - 58;
  const need = (h: number) => {
    if (y - h > FOOT) return;
    page = doc.addPage([W, H]);
    y = H - 54;
  };
  // Characters the font lacks (an emoji, say) would print as boxes.
  const known = new Set(regular.getCharacterSet());
  const clean = (s: string) => [...s.normalize("NFC").replace(/\s+/g, " ")].filter((ch) => known.has(ch.codePointAt(0)!)).join("").trim();
  const wrap = (s: string, f: PDFFont, size: number, width: number) => {
    const lines = [""];
    for (const word of clean(s).split(" ")) {
      const next = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
      if (lines[lines.length - 1] && f.widthOfTextAtSize(next, size) > width) lines.push(word);
      else lines[lines.length - 1] = next;
    }
    return lines;
  };
  const text = (s: string, o: { size?: number; f?: PDFFont; color?: ReturnType<typeof rgb>; x?: number; gap?: number; lead?: string } = {}) => {
    const { size = 10, f = regular, color = NAVY, x = X, gap = 4 } = o;
    const step = size * 1.5;
    wrap(s, f, size, W - X - x).forEach((l, i) => {
      need(step);
      y -= step;
      if (i === 0 && o.lead) page.drawText(clean(o.lead), { x: X, y, size, font: bold, color: SAFFRON });
      page.drawText(l, { x, y, size, font: f, color });
    });
    y -= gap;
  };
  const heading = (s: string) => {
    need(115);
    y -= 12;
    text(s, { size: 14, f: bold, gap: 4 });
    page.drawLine({ start: { x: X, y }, end: { x: W - X, y }, thickness: 0.75, color: RULE });
    y -= 6;
  };
  const date = (d: string) => formatDate(d, locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  page.drawRectangle({ x: 0, y: H - 30, width: W, height: 30, color: NAVY });
  page.drawText("ANANTA VIHARA", { x: X, y: H - 20, size: 10, font: bold, color: rgb(0.97, 0.64, 0.23) });
  page.drawText(code, { x: W - X - regular.widthOfTextAtSize(code, 10), y: H - 20, size: 10, font: regular, color: rgb(1, 1, 1) });
  text(title, { size: 20, f: bold, gap: 2 });
  if (name) text(`${c.madeFor}: ${name}`, { size: 12, f: bold, gap: 2 });
  text([date(plan.arrival), j.people === 1 ? c.person : put(c.people, { n: j.people })].join(" · "), { color: MUTED });
  if (j.ai?.summary) text(j.ai.summary, { gap: 6 });

  plan.days.forEach((items, d) => {
    const day = j.days[d];
    heading(`${put(c.day, { n: d + 1 })} · ${date(day.date)}`);
    text(day.km > 0 ? `${put(c.road, { n: `${Math.round(day.km)}${day.partial ? "+" : ""}` })} · ${put(c.driving, { t: lasts(day.mins, locale) })}` : c.noDrive, { color: MUTED });
    if (day.partial) text(c.partial, { size: 9, color: MUTED });
    for (const x of items) {
      need(34);
      text(x.txt, { x: X + (ta ? 86 : 66), f: x.kind === "temple" ? bold : regular, lead: clock(x.m, locale), gap: x.sub ? 0 : 5 });
      if (x.sub) text(x.sub, { x: X + (ta ? 86 : 66), size: 9, color: MUTED, gap: 5 });
    }
    for (const l of j.legs) if (l.day === d) for (const r of l.rests) text(put(c.restNear, { p: r.name }), { x: X + (ta ? 86 : 66), size: 9, color: MUTED });
    if (day.sleep) text(put(c.sleep, { p: day.sleep }), { color: MUTED });
  });

  const temples = [...new Set(j.stops.flatMap((s) => s.slug ?? []))].map((s) => j.temples[s]).filter(Boolean);
  if (temples.length) heading(c.templesTitle);
  for (const t of temples) {
    need(60);
    text(t.name, { size: 11, f: bold, gap: 0 });
    text([t.town, t.deity].filter(Boolean).join(" · "), { size: 9, color: MUTED, gap: 2 });
    const about = t.about || t.points.slice(0, 3).join(" ");
    if (about) text(about, { size: 9.5, gap: 2 });
    if (t.hours) text(`${c.open} ${t.hours}${t.hoursVerified ? "" : ` (${c.unverified})`}`, { size: 9.5, gap: 9 });
  }

  heading(c.costs);
  const row = (label: string, amount: number, f: PDFFont) => {
    need(20);
    const v = rupees(amount);
    page.drawText(v, { x: W - X - f.widthOfTextAtSize(v, 10.5), y: y - 15.75, size: 10.5, font: f, color: NAVY });
    text(label, { size: 10.5, f, gap: 0 });
  };
  for (const l of j.cost.lines) {
    row(COST_NAMES[l.key][locale], l.amount, regular);
    text(l.how, { size: 9, color: MUTED, gap: 5 });
  }
  row(put(c.total, { n: j.people === 1 ? c.person : put(c.people, { n: j.people }) }), j.cost.total, bold);
  y -= 6;
  text(c.costNote, { size: 9, color: MUTED });

  if (j.ai?.tips.length) {
    heading(c.tips);
    for (const t of j.ai.tips) text(t, { x: X + 14, lead: "•" });
    text(c.aiNote, { size: 9, color: MUTED });
  }

  const site = env().APP_URL.replace(/^https?:\/\//, "");
  doc.getPages().forEach((p, i, all) => {
    p.drawText(clean(`${site} · ${i + 1}/${all.length}`), { x: X, y: 34, size: 8.5, font: regular, color: MUTED });
  });
  return doc.save();
}
