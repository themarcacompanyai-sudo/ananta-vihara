import "server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { formatDate } from "@/lib/dates";
import type { Plan } from "./planner";

const FOREST = rgb(0.07, 0.23, 0.2);
const GOLD = rgb(0.77, 0.64, 0.43);
const STONE = rgb(0.4, 0.4, 0.38);

/** ASCII-safe text for the standard PDF fonts (Tamil is omitted in the PDF). */
const safe = (s: string) => s.normalize("NFKD").replace(/[^\x20-\x7E]/g, "").trim();

function km(m: number | null) {
  return m == null ? "" : `${(m / 1000).toFixed(1)} km`;
}
function dur(s: number | null) {
  if (s == null) return "";
  const m = Math.round(s / 60);
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
}

export async function renderItineraryPdf(plan: Plan): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle("Ananta Vihara - Pilgrimage itinerary");
  const serif = await doc.embedFont(StandardFonts.TimesRoman);
  const sans = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let page = doc.addPage([595, 842]);
  let y = 780;
  const line = (text: string, opts: { size?: number; font?: typeof sans; color?: ReturnType<typeof rgb>; x?: number } = {}) => {
    if (y < 70) {
      page = doc.addPage([595, 842]);
      y = 780;
    }
    page.drawText(safe(text), { x: opts.x ?? 50, y, size: opts.size ?? 10, font: opts.font ?? sans, color: opts.color ?? rgb(0.15, 0.16, 0.15) });
    y -= (opts.size ?? 10) + 8;
  };

  page.drawRectangle({ x: 0, y: 812, width: 595, height: 30, color: FOREST });
  page.drawText("ANANTA VIHARA", { x: 50, y: 822, size: 11, font: bold, color: GOLD });
  line("Pilgrimage itinerary", { size: 24, font: serif, color: FOREST });
  const meta = [
    plan.input.travelDate ? formatDate(plan.input.travelDate, "en", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : "",
    `${plan.input.travellers} traveller${plan.input.travellers === 1 ? "" : "s"}`,
    `Start: ${plan.input.startLabel}`,
  ].filter(Boolean);
  line(meta.join("  |  "), { color: STONE });
  y -= 6;

  let n = 0;
  for (const s of plan.stops) {
    const time = s.arrive ? `${s.arrive}${s.depart && s.depart !== s.arrive ? `-${s.depart}` : ""}` : s.depart ?? "";
    if (s.leg && (s.leg.distance_m != null || s.leg.duration_s != null)) {
      const legTxt = s.leg.kind === "routed" ? `${km(s.leg.distance_m)} by road${s.leg.duration_s ? `, about ${dur(s.leg.duration_s)}` : ""}` : `${km(s.leg.distance_m)} straight-line (road distance longer)`;
      line(`    |  ${legTxt}`, { size: 9, color: STONE });
    }
    const label = s.kind === "temple" ? `${++n}. ${s.label}` : s.kind === "lunch" ? "Lunch break" : s.kind === "start" ? `Start - ${s.label}` : `Return - ${s.label}`;
    page.drawText(safe(time), { x: 50, y, size: 10, font: bold, color: GOLD });
    line(label + (s.kind === "temple" ? `   (allow ~${s.visit_minutes} min)` : ""), { size: 12, font: s.kind === "temple" ? serif : sans, x: 120 });
  }
  y -= 10;
  if (plan.total_distance_m != null) line(`Total distance: ${km(plan.total_distance_m)} ${plan.distance_kind === "routed" ? "by road" : "straight-line (road distance longer)"}`);
  if (plan.total_minutes != null) line(`Estimated day length: ${dur(plan.total_minutes * 60)}`);
  if (plan.skipped.length) line(`Not routed (location not yet verified): ${plan.skipped.join(", ")}`, { color: STONE, size: 9 });
  y -= 10;
  line("All timings are estimates. Temples may close for rituals or festivals -", { size: 9, color: STONE });
  line("please confirm opening hours with each temple before you travel.", { size: 9, color: STONE });
  return doc.save();
}
