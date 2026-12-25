import type { ReactNode } from "react";

/** Pieces of the approved admin design with no browser code, usable from server and client components. */

const PILLS: Record<string, string> = {
  Enquiry: "saffron", "Pending payment": "lotus", Confirmed: "blue", "Checked in": "green", Cancelled: "red", Expired: "red", "No show": "red",
  Captured: "green", Paid: "green", "Link sent": "saffron", Refunded: "red", Failed: "red",
  "Needs review": "saffron", Approved: "blue", Scheduled: "lotus", Published: "green", Rejected: "red",
  Delivered: "green", Sent: "blue", Alert: "red", "Not connected": "red", Ready: "saffron",
  "In production": "blue", "Ready for review": "saffron", "Changes needed": "red", Posted: "green",
  "New lead": "saffron", Qualified: "blue", Hot: "red", Warm: "lotus", Converted: "green",
};

export function Pill({ s, tone, plain }: { s: ReactNode; tone?: "saffron" | "lotus" | "blue" | "green" | "red" | ""; plain?: boolean }) {
  const t = tone ?? (typeof s === "string" ? PILLS[s] : "") ?? "";
  return <span className={`pill${t ? ` pill--${t}` : ""}${plain ? " pill--plain" : ""}`}>{s}</span>;
}

const TINTS = ["--sandal", "--mist", "--lotus", "--saffron-s", "--green-s"];

export function Avatar({ name, i = 0 }: { name: string; i?: number }) {
  const letters = name.trim().split(/\s+/).map((x) => x[0]).join("").slice(0, 2).toUpperCase();
  return (
    <span className="av" style={{ ["--c" as string]: `rgb(var(${TINTS[i % 5]}))` }} aria-hidden>
      {letters}
    </span>
  );
}

export function PageHead({ eyebrow, title, em, text, actions }: { eyebrow: string; title: string; em?: string; text?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="ph">
      <div>
        <span className="ph__eyebrow">{eyebrow}</span>
        <h1>
          {title} {em && <em>{em}</em>}
        </h1>
        {text && <p>{text}</p>}
      </div>
      {actions && <div className="ph__actions">{actions}</div>}
    </div>
  );
}

export function CardHead({ title, text, children }: { title: ReactNode; text?: ReactNode; children?: ReactNode }) {
  return (
    <div className="card__head">
      <div>
        <h3>{title}</h3>
        {text && <p>{text}</p>}
      </div>
      {children}
    </div>
  );
}

export function ago(at: string | Date, now = Date.now()): string {
  const m = Math.round((now - new Date(at).getTime()) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
}
