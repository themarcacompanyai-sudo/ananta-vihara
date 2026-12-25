"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { PRESETS, type DateRange } from "@/lib/domain/range";

export function RangeBar({ range, today }: { range: DateRange; today: string }) {
  const router = useRouter();
  const path = usePathname();
  const [f, setF] = useState(range);
  const go = (q: string) => router.push(`${path}${q}`, { scroll: false });
  return (
    <form className="range" onSubmit={(e) => { e.preventDefault(); go(`?p=custom&from=${f.from}&to=${f.to}`); }}>
      <select aria-label="Quick range" value={f.preset} onChange={(e) => { const p = e.target.value as DateRange["preset"]; setF({ ...f, preset: p }); if (p !== "custom") go(`?p=${p}`); }}>{Object.entries(PRESETS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      <input type="date" aria-label="From date" required max={today} value={f.from} onChange={(e) => setF({ ...f, preset: "custom", from: e.target.value })} />
      <span className="range__to">→</span>
      <input type="date" aria-label="To date" required max={today} value={f.to} onChange={(e) => setF({ ...f, preset: "custom", to: e.target.value })} />
      <button className="btn btn--saffron btn--sm" type="submit">Apply</button>
      {range.preset !== "month" && <button className="linkbtn" type="button" onClick={() => go("")}>Reset</button>}
    </form>
  );
}
