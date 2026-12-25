/**
 * Small server-rendered charts for the admin. One series, one hue (navy),
 * values on hover via <title>, and a data table for every chart.
 */
import type { ReactNode } from "react";

export interface Datum {
  label: string;
  value: number;
  display: string;
}

const W = 640;
const H = 220;
const PAD = { l: 8, r: 8, t: 16, b: 28 };

export function ColumnChart({ data, title, empty = "No data in this period." }: { data: Datum[]; title: string; empty?: string }) {
  const max = Math.max(0, ...data.map((d) => d.value));
  if (max === 0) return <ChartShell title={title} data={data}><p className="py-10 text-center text-sm text-stone">{empty}</p></ChartShell>;
  const n = data.length;
  const slot = (W - PAD.l - PAD.r) / n;
  const bw = Math.max(6, Math.min(28, slot * 0.56));
  const ih = H - PAD.t - PAD.b;
  const peak = data.reduce((iMax, d, i, a) => (d.value > a[iMax].value ? i : iMax), 0);
  return (
    <ChartShell title={title} data={data}>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${title}: ${data.map((d) => `${d.label} ${d.display}`).join(", ")}`}>
        {[0.5, 1].map((f) => (
          <line key={f} x1={PAD.l} x2={W - PAD.r} y1={PAD.t + ih * (1 - f)} y2={PAD.t + ih * (1 - f)} stroke="#e3e6ec" strokeWidth={1} />
        ))}
        <line x1={PAD.l} x2={W - PAD.r} y1={PAD.t + ih} y2={PAD.t + ih} stroke="#c9cfd9" strokeWidth={1} />
        {data.map((d, i) => {
          const h = Math.max(d.value > 0 ? 2 : 0, (d.value / max) * ih);
          const x = PAD.l + slot * i + (slot - bw) / 2;
          const y = PAD.t + ih - h;
          const r = Math.min(4, bw / 2, h);
          return (
            <g key={d.label} className="group">
              <title>{`${d.label}: ${d.display}`}</title>
              <rect x={PAD.l + slot * i} y={PAD.t} width={slot} height={ih} fill="transparent" />
              {h > 0 && (
                <path
                  d={`M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${y + h} Z`}
                  className="fill-[#1e293d] transition-opacity group-hover:fill-[#f7a33b]"
                />
              )}
              <text x={x + bw / 2} y={H - 10} textAnchor="middle" className="fill-[#6b6f69] text-[11px]">{d.label}</text>
              {i === peak && <text x={x + bw / 2} y={y - 5} textAnchor="middle" className="fill-[#252a26] text-[11px] font-semibold">{d.display}</text>}
            </g>
          );
        })}
      </svg>
    </ChartShell>
  );
}

/** Ranked horizontal bars: categories with long names (status, source, funnel). */
export function BarList({ data, title, empty = "No data in this period." }: { data: Datum[]; title: string; empty?: string }) {
  const max = Math.max(0, ...data.map((d) => d.value));
  return (
    <ChartShell title={title} data={data}>
      {max === 0 ? (
        <p className="py-6 text-center text-sm text-stone">{empty}</p>
      ) : (
        <ul className="space-y-2.5">
          {data.map((d) => (
            <li key={d.label} title={`${d.label}: ${d.display}`} className="grid grid-cols-[minmax(7rem,11rem)_1fr_auto] items-center gap-3 text-sm">
              <span className="truncate text-charcoal">{d.label}</span>
              <span className="h-2.5 rounded-r bg-[#e2e9f3]">
                <span className="block h-full rounded-r bg-[#1e293d]" style={{ width: `${(d.value / max) * 100}%` }} />
              </span>
              <span className="tabular-nums text-charcoal">{d.display}</span>
            </li>
          ))}
        </ul>
      )}
    </ChartShell>
  );
}

function ChartShell({ title, data, children }: { title: string; data: Datum[]; children: ReactNode }) {
  return (
    <figure>
      <figcaption className="mb-3 text-sm font-semibold text-[#1e293d]">{title}</figcaption>
      {children}
      {data.length > 0 && (
        <details className="mt-2 text-xs">
          <summary className="!py-1 text-stone">Show table</summary>
          <table className="adm-table mt-2">
            <tbody>
              {data.map((d) => (
                <tr key={d.label}>
                  <td>{d.label}</td>
                  <td className="text-right tabular-nums">{d.display}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </figure>
  );
}
