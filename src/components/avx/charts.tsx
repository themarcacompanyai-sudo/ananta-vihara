import type { ReactNode } from "react";
import { formatINR } from "@/lib/money";

/** The approved design's charts. Values are always readable as text beside or on each mark. */

export const inrK = (paise: number) => {
  const r = paise / 100;
  return r >= 100_000 ? `₹${(r / 100_000).toFixed(1).replace(/\.0$/, "")}L` : r >= 1000 ? `₹${(r / 1000).toFixed(1).replace(/\.0$/, "")}k` : `₹${Math.round(r)}`;
};
export const count = (n: number) => n.toLocaleString("en-IN");

export interface BarLinePoint { label: string; bar: number; line: number }

export function BarLine({ data, label, barName, lineName, percent = false, money = true, lineMoney = false }: { data: BarLinePoint[]; label: string; barName: string; lineName: string; percent?: boolean; money?: boolean; lineMoney?: boolean }) {
  const [W, H] = [760, 260];
  const P = { l: 52, r: 46, t: 18, b: 30 };
  const [iw, ih] = [W - P.l - P.r, H - P.t - P.b];
  const maxB = Math.max(...data.map((d) => d.bar), money ? 100_000 : 4) * 1.15;
  const maxL = percent ? 100 : Math.max(...data.map((d) => d.line), lineMoney ? 10_000 : 4) * 1.25;
  const bw = iw / Math.max(data.length, 1);
  const fb = money ? inrK : (v: number) => String(Math.round(v));
  const fl = percent ? (v: number) => `${Math.round(v)}%` : lineMoney ? inrK : (v: number) => String(Math.round(v));
  const y = (v: number) => P.t + ih - (v / maxB) * ih;
  const yl = (v: number) => P.t + ih - (v / maxL) * ih;
  const pts = data.map((d, i) => [P.l + bw * i + bw / 2, yl(d.line)] as const);
  const len = pts.reduce((a, p, i) => (i ? a + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
  const every = Math.ceil(data.length / 16);
  const full = (v: number, m: boolean) => (m ? formatINR(Math.round(v)) : count(Math.round(v)));
  return (
    <>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const gy = P.t + ih * (1 - f);
          return <g key={f}><line x1={P.l} x2={W - P.r} y1={gy} y2={gy} stroke="rgba(30,41,61,.07)" /><text x={P.l - 8} y={gy + 4} textAnchor="end">{fb(maxB * f)}</text><text x={W - P.r + 8} y={gy + 4}>{fl(maxL * f)}</text></g>;
        })}
        {data.map((d, i) => {
          const x = P.l + bw * i + bw * 0.16;
          const w = Math.max(bw * 0.68, 2);
          const top = y(d.bar);
          return <g key={i}><rect className="bar" style={{ ["--i" as string]: Math.min(i, 30) }} x={x} y={top} width={w} height={Math.max(P.t + ih - top, 0)} rx={Math.min(8, w / 2)} fill={i === data.length - 1 ? "rgb(247,163,59)" : "rgb(30,41,61)"} />{i % every === 0 && <text x={x + w / 2} y={H - 8} textAnchor="middle">{d.label}</text>}</g>;
        })}
        <path className="line" d={pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ")} fill="none" stroke="rgb(184,98,10)" strokeWidth={3} strokeLinecap="round" style={{ ["--len" as string]: Math.max(1, Math.round(len)) }} />
        {data.length <= 40 && pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={4} fill="#fff" stroke="rgb(184,98,10)" strokeWidth={2.5} />)}
        {data.map((d, i) => {
          const tx = Math.min(Math.max(P.l + bw * i + bw / 2 - 80, 0), W - 160);
          const ty = Math.max(Math.min(y(d.bar), yl(d.line)) - 58, 0);
          return (
            <g className="col" key={i}>
              <rect x={P.l + bw * i} y={P.t} width={bw} height={ih} fill="transparent" />
              <g className="tip" pointerEvents="none"><rect x={tx} y={ty} width={160} height={46} rx={10} fill="#fff" stroke="rgba(30,41,61,.15)" /><text x={tx + 9} y={ty + 19} style={{ fill: "rgb(30,41,61)", fontWeight: 700 }}>{d.label} · {full(d.bar, money)}</text><text x={tx + 9} y={ty + 36}>{lineName}: {percent ? `${Math.round(d.line)}%` : full(d.line, lineMoney)}</text></g>
            </g>
          );
        })}
      </svg>
      <details className="tableview">
        <summary>Show as a table</summary>
        <div className="tbl-wrap" style={{ maxHeight: "16rem", overflow: "auto" }}><table><thead><tr><th>Period</th><th className="num">{barName}</th><th className="num">{lineName}</th></tr></thead><tbody>{data.map((d, i) => <tr key={i}><td>{d.label}</td><td className="num">{full(d.bar, money)}</td><td className="num">{percent ? `${Math.round(d.line)}%` : full(d.line, lineMoney)}</td></tr>)}</tbody></table></div>
      </details>
    </>
  );
}

const DONUT = ["rgb(30,41,61)", "rgb(65,79,105)", "rgb(247,163,59)", "rgb(184,98,10)", "rgb(22,128,84)", "rgb(128,30,45)"];

export function Donut({ parts }: { parts: { name: string; n: number }[] }) {
  // Six slices at most; the rest are added together.
  const top = parts.length > 6 ? [...parts.slice(0, 5), { name: "Other", n: parts.slice(5).reduce((a, p) => a + p.n, 0) }] : parts;
  const total = top.reduce((a, p) => a + p.n, 0) || 1;
  const C = 2 * Math.PI * 60;
  const start = top.map((_, i) => (top.slice(0, i).reduce((a, p) => a + p.n, 0) / total) * C);
  return (
    <div className="donut">
      <svg viewBox="0 0 160 160" aria-hidden>{top.map((p, i) => <circle key={p.name} cx={80} cy={80} r={60} stroke={DONUT[i]} strokeDasharray={`${Math.max((p.n / total) * C - 2, 0)} ${C}`} strokeDashoffset={-start[i]} />)}</svg>
      <div className="hbar" style={{ flex: 1, minWidth: "12.5rem" }}>{top.map((p, i) => <div className="hbar__row" key={p.name}><span>{p.name}</span><span className="hbar__track"><span className="hbar__fill" style={{ display: "block", width: `${(p.n / total) * 100}%`, ["--c" as string]: DONUT[i], ["--i" as string]: i }} /></span><b>{Math.round((p.n / total) * 100)}%</b></div>)}</div>
    </div>
  );
}

export function HBars({ rows, colors }: { rows: { name: ReactNode; n: number; text?: ReactNode }[]; colors: string[] }) {
  const max = Math.max(...rows.map((r) => r.n), 1);
  return <div className="hbar">{rows.map((r, i) => <div className="hbar__row" key={i}><span>{r.name}</span><span className="hbar__track"><span className="hbar__fill" style={{ display: "block", width: `${(r.n / max) * 100}%`, ["--i" as string]: i, ["--c" as string]: `rgb(var(${colors[i % colors.length]}))` }} /></span><b>{r.text ?? count(r.n)}</b></div>)}</div>;
}

export function Gauge({ value }: { value: number }) {
  const C = 2 * Math.PI * 70;
  return (
    <div className="gauge" role="img" aria-label={`${value} out of 100`}>
      <svg viewBox="0 0 180 180" aria-hidden><circle className="g-bg" cx={90} cy={90} r={70} /><circle className="g-fg" cx={90} cy={90} r={70} style={{ ["--c" as string]: C.toFixed(1), ["--o" as string]: (C * (1 - value / 100)).toFixed(1) }} /></svg>
      <div className="gauge__val"><b>{value}</b><small>out of 100</small></div>
    </div>
  );
}

export function Delta({ now, before, days }: { now: number; before: number; days: number }) {
  if (!before) return <span className="pill pill--plain">No earlier data</span>;
  const p = ((now - before) / before) * 100;
  return <span className={`delta ${p >= 0 ? "delta--up" : "delta--down"}`} title={`vs the previous ${days} day${days > 1 ? "s" : ""}`}>{p >= 0 ? "▲" : "▼"} {Math.abs(p).toFixed(0)}%</span>;
}
