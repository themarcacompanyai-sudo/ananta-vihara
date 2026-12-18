import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function PageHeader({ title, eyebrow, actions, children }: { title: string; eyebrow?: string; actions?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <p className="adm-eyebrow">{eyebrow}</p>}
        <h1 className="font-display text-4xl leading-tight text-forest">{title}</h1>
        {children && <div className="mt-2 max-w-3xl text-sm text-stone">{children}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function Card({ title, actions, children, className, pad = true }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={cn("adm-card", className)}>
      {(title || actions) && (
        <div className="flex items-center justify-between gap-4 border-b border-mist/70 px-5 py-3.5">
          {title && <h2 className="font-sans text-[0.75rem] font-semibold tracking-[0.14em] text-forest uppercase">{title}</h2>}
          {actions}
        </div>
      )}
      <div className={pad ? "p-5" : ""}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, hint, href, tone }: { label: string; value: ReactNode; hint?: ReactNode; href?: string; tone?: "gold" | "alert" }) {
  const body = (
    <div className={cn("adm-card h-full p-5 transition-shadow", href && "hover:shadow-md")}>
      <p className="text-[0.7rem] font-semibold tracking-[0.14em] text-stone uppercase">{label}</p>
      <p className={cn("mt-2 font-sans text-[1.75rem] leading-none font-semibold tracking-tight tabular-nums", tone === "alert" ? "text-red-700" : tone === "gold" ? "text-[#9a7b45]" : "text-forest")}>{value}</p>
      {hint && <p className="mt-2 text-xs text-stone">{hint}</p>}
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

const TONES: Record<string, string> = {
  green: "bg-emerald/10 text-emerald ring-emerald/25",
  gold: "bg-gold/15 text-[#7d6233] ring-gold/40",
  red: "bg-red-50 text-red-700 ring-red-200",
  grey: "bg-charcoal/5 text-stone ring-charcoal/10",
  blue: "bg-sky-50 text-sky-800 ring-sky-200",
};
export function Badge({ children, tone = "grey" }: { children: ReactNode; tone?: keyof typeof TONES }) {
  return <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-[0.7rem] font-medium whitespace-nowrap ring-1 ring-inset", TONES[tone])}>{children}</span>;
}

export const STATUS_TONE: Record<string, keyof typeof TONES> = {
  confirmed: "green",
  checked_in: "blue",
  checked_out: "grey",
  pending_payment: "gold",
  requested: "gold",
  cancelled: "red",
  expired: "grey",
  no_show: "red",
  captured: "green",
  paid: "green",
  partially_paid: "gold",
  unpaid: "gold",
  refunded: "grey",
  partially_refunded: "gold",
  failed: "red",
  created: "grey",
  published: "green",
  draft: "grey",
  verified: "green",
  unverified: "gold",
  rejected: "red",
  generated: "blue",
  pending_review: "gold",
  approved: "blue",
  scheduled: "blue",
  archived: "grey",
  open: "gold",
  in_progress: "blue",
  done: "green",
  resolved: "green",
  closed: "grey",
  new: "gold",
  contacted: "blue",
  converted: "green",
  sent: "green",
  not_configured: "grey",
  pending: "gold",
  processed: "green",
};
export const StatusBadge = ({ status }: { status: string }) => <Badge tone={STATUS_TONE[status] ?? "grey"}>{status.replace(/_/g, " ")}</Badge>;

export function Table({ head, children, empty, colSpan }: { head: ReactNode[]; children: ReactNode; empty?: string; colSpan?: number }) {
  const hasRows = Array.isArray(children) ? children.length > 0 : Boolean(children);
  return (
    <div className="overflow-x-auto">
      <table className="adm-table">
        <thead>
          <tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {hasRows ? children : (
            <tr>
              <td colSpan={colSpan ?? head.length} className="py-10 text-center text-stone">
                {empty ?? "Nothing here yet."}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export function Field({ label, children, hint, className }: { label: string; children: ReactNode; hint?: ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="adm-label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-stone">{hint}</span>}
    </label>
  );
}

export function Notice({ children, tone = "gold" }: { children: ReactNode; tone?: "gold" | "red" | "grey" }) {
  return <div className={cn("rounded-md border-l-4 px-4 py-3 text-sm", tone === "red" ? "border-red-600 bg-red-50 text-red-900" : tone === "grey" ? "border-mist bg-white text-stone" : "border-gold bg-gold/10 text-charcoal")}>{children}</div>;
}

export function FilterBar({ children }: { children: ReactNode }) {
  return <form className="mb-5 flex flex-wrap items-end gap-3">{children}</form>;
}

export function Pager({ page, hasMore, base }: { page: number; hasMore: boolean; base: string }) {
  const join = base.includes("?") ? "&" : "?";
  return (
    <div className="flex items-center justify-end gap-3 px-5 py-3 text-sm">
      {page > 1 && <Link className="adm-btn adm-btn-secondary" href={`${base}${join}page=${page - 1}`}>Previous</Link>}
      <span className="text-stone">Page {page}</span>
      {hasMore && <Link className="adm-btn adm-btn-secondary" href={`${base}${join}page=${page + 1}`}>Next</Link>}
    </div>
  );
}
