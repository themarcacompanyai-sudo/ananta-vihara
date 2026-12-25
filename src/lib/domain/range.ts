import { addDays, daysBetween, formatDate, isIsoDate } from "@/lib/dates";

export const PRESETS = { today: "Today", yesterday: "Yesterday", d7: "Last 7 days", d30: "Last 30 days", month: "This month", lastmonth: "Last month", year: "This year", custom: "Custom" } as const;
export type Preset = keyof typeof PRESETS;
export interface DateRange { preset: Preset; from: string; to: string }

export function presetRange(p: Exclude<Preset, "custom">, today: string): { from: string; to: string } {
  const first = `${today.slice(0, 7)}-01`;
  const before = addDays(first, -1);
  return {
    today: { from: today, to: today }, yesterday: { from: addDays(today, -1), to: addDays(today, -1) }, d7: { from: addDays(today, -6), to: today }, d30: { from: addDays(today, -29), to: today },
    month: { from: first, to: today }, lastmonth: { from: `${before.slice(0, 7)}-01`, to: before }, year: { from: `${today.slice(0, 4)}-01-01`, to: today },
  }[p];
}

/** Reads ?p=, ?from= and ?to=. Anything odd falls back to this month; at most three years. */
export function readRange(sp: Record<string, string | string[] | undefined>, today: string): DateRange {
  const p = String(sp.p ?? "month");
  if (p === "custom") {
    let [from, to] = [String(sp.from ?? ""), String(sp.to ?? "")];
    if (isIsoDate(from) && isIsoDate(to)) {
      if (to < from) [from, to] = [to, from];
      if (to > today) to = today;
      if (from > to) from = to;
      if (daysBetween(from, to) > 1095) from = addDays(to, -1095);
      return { preset: "custom", from, to };
    }
  }
  const preset = p !== "custom" && Object.hasOwn(PRESETS, p) ? (p as Exclude<Preset, "custom">) : "month";
  return { preset, ...presetRange(preset, today) };
}

export const rangeDays = (r: { from: string; to: string }) => daysBetween(r.from, r.to) + 1;
export const previousRange = (r: { from: string; to: string }) => ({ from: addDays(r.from, -rangeDays(r)), to: addDays(r.from, -1) });
export const rangeLabel = (r: { from: string; to: string }) => (r.from === r.to ? formatDate(r.from) : `${formatDate(r.from, "en", { day: "numeric", month: "short" })} – ${formatDate(r.to)}`);

/** Days up to two months, then calendar months. */
export function buckets(r: { from: string; to: string }): { from: string; to: string; label: string }[] {
  const n = rangeDays(r);
  if (n <= 62) return Array.from({ length: n }, (_, i) => { const d = addDays(r.from, i); return { from: d, to: d, label: n <= 14 ? formatDate(d, "en", { day: "numeric", month: "short" }) : String(Number(d.slice(8))) }; });
  const out = [];
  for (let d = `${r.from.slice(0, 7)}-01`; d <= r.to; ) {
    const next = `${addDays(d, 32).slice(0, 7)}-01`;
    const end = addDays(next, -1);
    out.push({ from: d < r.from ? r.from : d, to: end > r.to ? r.to : end, label: formatDate(d, "en", { month: "short" }) + (n > 400 ? ` '${d.slice(2, 4)}` : "") });
    d = next;
  }
  return out;
}
