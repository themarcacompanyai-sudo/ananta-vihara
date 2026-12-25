import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

function accent(title: string): ReactNode {
  const parts = title.split(/\*([^*]+)\*/);
  return parts.length === 1 ? title : parts.map((p, i) => (i % 2 ? <em key={i}>{p}</em> : p));
}

export function PageHeader({ title, eyebrow, actions, children }: { title: string; eyebrow?: string; actions?: ReactNode; children?: ReactNode }) {
  return (
    <header className="adm-ph">
      <div>
        {eyebrow && <p className="adm-eyebrow">{eyebrow}</p>}
        <h1>{accent(title)}</h1>
        {children && <div className="adm-ph__sub">{children}</div>}
      </div>
      {actions && <div className="adm-ph__actions">{actions}</div>}
    </header>
  );
}

export function Card({ title, actions, children, className, pad = true }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={cn("adm-card", className)}>
      {(title || actions) && (
        <div className="adm-card__head">
          {title && <h2>{title}</h2>}
          {actions}
        </div>
      )}
      <div className={pad ? "adm-card__body" : "adm-card__body--flush"}>{children}</div>
    </section>
  );
}

const ICON_BG = { sandal: "rgb(246 238 223)", saffron: "rgb(253 230 196)", mist: "rgb(226 233 243)", lotus: "rgb(248 212 216)", green: "rgb(214 240 226)" } as const;

export function Stat({ label, value, hint, href, tone, icon, color = "sandal" }: { label: string; value: ReactNode; hint?: ReactNode; href?: string; tone?: "gold" | "alert"; icon?: ReactNode; color?: keyof typeof ICON_BG }) {
  const inner = (
    <>
      <div className="adm-kpi__top">
        <span className="adm-kpi__label">{label}</span>
        {icon && (
          <span className="adm-kpi__icon" style={{ "--c": ICON_BG[color] } as React.CSSProperties} aria-hidden>
            {icon}
          </span>
        )}
      </div>
      <span className={cn("adm-kpi__val", tone === "alert" && "adm-kpi__val--alert", tone === "gold" && "adm-kpi__val--gold")}>{value}</span>
      {hint && <span className="adm-kpi__hint">{hint}</span>}
    </>
  );
  return href ? <Link className="adm-kpi" href={href}>{inner}</Link> : <div className="adm-kpi">{inner}</div>;
}

const TONES: Record<string, string> = {
  green: "adm-pill--green",
  gold: "adm-pill--gold",
  red: "adm-pill--red",
  grey: "",
  blue: "adm-pill--blue",
};
export function Badge({ children, tone = "grey" }: { children: ReactNode; tone?: keyof typeof TONES }) {
  return <span className={cn("adm-pill", TONES[tone])}>{children}</span>;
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
  return <div className={cn("adm-notice", tone === "red" ? "adm-notice--red" : tone === "grey" ? "adm-notice--grey" : "adm-notice--gold")}>{children}</div>;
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
