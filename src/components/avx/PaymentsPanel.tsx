"use client";

import Link from "next/link";
import { useState } from "react";
import type { InvoiceSnapshot } from "@/server/services/invoices";
import type { PaymentFilterName, PaymentLine } from "@/server/console/operations";
import { whatsappLink } from "@/lib/domain/desk";
import { Ic, type IconName } from "./Icon";
import { Field, FormFoot, Modal, copyText, useConsole } from "./kit";
import { PageHead, Pill } from "./view";
import { fdy, inr, istDay } from "./format";
import { useDesk } from "./desk/Desk";

interface OpenBooking { id: string; reference: string; guest: string; confirmed: boolean; phone: string; due: number; advance: number }
interface Invoice { bookingId: string; number: string; gst: boolean; snapshot: InvoiceSnapshot }

export function PaymentsPanel({ lines, kpis, connected, filter, filters, can }: {
  lines: PaymentLine[]; kpis: { collected: number; due: number; links: number; refunded: number }; connected: boolean; filter: PaymentFilterName; filters: readonly PaymentFilterName[]; can: { link: boolean; refund: boolean; settings: boolean };
}) {
  const { openBooking } = useDesk();
  const { run, busy } = useConsole();
  const [inv, setInv] = useState<Invoice | null>(null);
  const [open, setOpen] = useState<OpenBooking[] | null>(null);
  const [kind, setKind] = useState("advance");
  const [refund, setRefund] = useState<PaymentLine | null>(null);
  const [made, setMade] = useState<{ url: string; whatsapp: string | null; amount: number } | null>(null);

  const cards: [string, number, IconName, string][] = [["Collected this month", kpis.collected, "rupee", "--green-s"], ["Balance due (upcoming)", kpis.due, "alert", "--saffron-s"], ["Links awaiting payment", kpis.links, "link", "--lotus"], ["Refunded (12 months)", kpis.refunded, "refresh", "--mist"]];
  const invoice = async (bookingId: string) => {
    const r = await run<Omit<Invoice, "bookingId">>("payments.invoice", { id: bookingId }, undefined, { refresh: false, key: bookingId });
    if (r) setInv({ bookingId, ...r });
  };
  const s = inv?.snapshot;
  const q = s?.quote;
  const rate = q && q.taxable_paise ? Math.round((q.tax_paise / q.taxable_paise) * 1000) / 10 : 0;

  return (
    <div className="avx avx-page">
      <PageHead
        eyebrow="Operations" title="Payments" text="Advance and balance payments, Razorpay links, refunds and GST invoices."
        actions={can.link && <button className="btn btn--saffron btn--sm" type="button" disabled={busy !== null} onClick={async () => { setKind("advance"); setOpen(await run<OpenBooking[]>("payments.open-bookings", {}, undefined, { refresh: false })); }}><Ic n="link" />Create payment link</button>}
      />
      <div className="card card--navy" style={{ marginBottom: "1rem", display: "flex", flexWrap: "wrap", gap: "1rem", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", gap: ".875rem", alignItems: "center" }}>
          <span className="kpi__icon" style={{ ["--c" as string]: "rgb(var(--saffron))" }}><Ic n="card" /></span>
          <div>
            <h3>Razorpay · {connected ? "connected" : "not connected"}</h3>
            <p style={{ margin: ".125rem 0 0", color: "rgba(255,255,255,.75)", fontSize: ".8438rem" }}>{connected ? "Guests pay online from their link, and the booking updates by itself when the money arrives." : "Guests can't pay online yet. Payment links still open a page with the amount and your contact details, and staff can mark money received."}</p>
          </div>
        </div>
        {!connected && can.settings && <Link className="btn btn--saffron btn--sm" href="/admin/settings">Connect in Settings</Link>}
      </div>
      <div className="grid g-kpi" style={{ marginBottom: "1rem" }}>
        {cards.map(([l, v, i, c]) => (
          <div className="kpi" key={l}><div className="kpi__top"><span className="kpi__label">{l}</span><span className="kpi__icon" style={{ ["--c" as string]: `rgb(var(${c}))` }}><Ic n={i} /></span></div><span className="kpi__val">{inr(v)}</span></div>
        ))}
      </div>
      <section className="card">
        <div className="card__head card__head--wrap">
          <div className="chips">{filters.map((k) => <Link key={k} className="chip" role="button" aria-pressed={k === filter} href={k === "All" ? "/admin/payments" : `/admin/payments?f=${encodeURIComponent(k)}`}>{k}</Link>)}</div>
          <a className="btn btn--ghost btn--sm" download href="/api/v1/admin/reports/payments"><Ic n="log" />Export CSV</a>
        </div>
        <div className="tbl-wrap">
          <table>
            <thead><tr><th>Payment ID</th><th>Booking</th><th>Type</th><th>Method</th><th>Date</th><th className="num">Amount</th><th>Status</th><th><span className="sr">Actions</span></th></tr></thead>
            <tbody>
              {lines.map((p) => (
                <tr key={p.key}>
                  <td><b style={{ fontFamily: "ui-monospace,monospace", fontSize: ".7813rem" }}>{p.shown}</b></td>
                  <td className="click" role="button" tabIndex={0} onClick={() => openBooking(p.bookingId)} onKeyDown={(e) => e.key === "Enter" && openBooking(p.bookingId)}><b>{p.reference}</b><small>{p.guest}</small></td>
                  <td>{p.kind}</td><td>{p.method}</td><td>{fdy(istDay(p.at))}</td>
                  <td className="num"><b style={p.amount < 0 ? { color: "rgb(var(--red))" } : undefined}>{inr(p.amount)}</b></td>
                  <td><Pill s={p.status} /></td>
                  <td>
                    <span style={{ display: "flex", gap: ".25rem", justifyContent: "flex-end" }}>
                      {p.invoice && <button className="btn btn--ghost btn--sm" type="button" disabled={busy === p.bookingId} onClick={() => void invoice(p.bookingId)}>Invoice</button>}
                      {can.refund && p.refundable > 0 && <button className="btn btn--ghost btn--sm" type="button" onClick={() => setRefund(p)}>Refund</button>}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!lines.length && <p className="empty">Nothing here yet.</p>}
        {lines.length === 200 && <p className="hint">Showing the latest 200. Export the CSV for everything.</p>}
      </section>

      <Modal open={inv !== null} onClose={() => setInv(null)} eyebrow={inv?.gst ? "Tax invoice" : "Invoice"} title={inv?.number ?? ""}>
        {inv && s && q && (
          <>
            <div className="kv">
              <div><span>Billed to</span><b>{s.guest.name}</b></div>
              <div><span>Stay</span><b>{s.booking.room} · {fdy(s.booking.check_in)} → {fdy(s.booking.check_out)}</b></div>
              <div><span>SAC</span><b>996311 (accommodation)</b></div>
              <div><span>{inr(Math.round(q.subtotal_paise / s.booking.nights))} × {s.booking.nights}</span><b>{inr(q.subtotal_paise)}</b></div>
              {q.tax_paise > 0 && <><div><span>CGST {rate / 2}%</span><b>{inr(q.tax_paise / 2)}</b></div><div><span>SGST {rate / 2}%</span><b>{inr(q.tax_paise / 2)}</b></div></>}
              <div className="total"><span>Total</span><b>{inr(q.total_paise)}</b></div>
              <div><span>Paid</span><b>{inr(s.amount_paid_paise - s.amount_refunded_paise)}</b></div>
              <div><span>GSTIN</span><b>{s.seller.gstin || "Not set"}</b></div>
            </div>
            <p className="info" style={{ marginTop: ".875rem" }}><Ic n="info" /><span>The figures are fixed when the invoice is first issued.{!s.seller.gstin && " Add your GSTIN in Settings before issuing tax invoices."} Confirm the GST treatment with your accountant.</span></p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: ".5rem", marginTop: ".875rem" }}>
              <button className="btn btn--ghost" type="button" onClick={() => setInv(null)}>Close</button>
              <a className="btn btn--saffron" href={`/api/v1/admin/bookings/${inv.bookingId}/invoice`} target="_blank" rel="noopener"><Ic n="log" />Print or save PDF</a>
            </div>
          </>
        )}
      </Modal>

      <Modal open={open !== null} onClose={() => { setOpen(null); setMade(null); }} eyebrow="Razorpay" title="Payment link for a booking">
        {made ? (
          <div className="form">
            <p className="info"><Ic n="check" /><span>Link for <b>{inr(made.amount)}</b> created. Send it to the guest; the booking is marked paid when the money arrives.</span></p>
            <Field label="Link"><input readOnly value={made.url} onFocus={(e) => e.target.select()} /></Field>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: ".5rem", flexWrap: "wrap" }}>
              <button className="btn btn--ghost" type="button" onClick={() => void copyText(made.url)}><Ic n="link" />Copy link</button>
              {made.whatsapp && <a className="btn btn--saffron" href={made.whatsapp} target="_blank" rel="noopener noreferrer"><Ic n="wa" />Send on WhatsApp</a>}
            </div>
          </div>
        ) : open?.length ? (
          <form className="form" onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const b = open.find((x) => x.id === f.get("b"))!;
            // An advance that is already covered falls through to the balance, as in the booking drawer.
            const purpose = kind === "advance" && (b.confirmed || b.advance === 0) ? "balance" : kind;
            const r = await run<{ url: string; amount: number }>("payment.link", { id: b.id, purpose, ...(kind === "other" && { amountRupees: Number(f.get("custom")) }) }, (d) => `Link for ${inr(d.amount)} created`);
            if (r) setMade({ ...r, whatsapp: whatsappLink(b.phone, `Namaste ${b.guest}, here is your payment link for booking ${b.reference} at Ananta Vihara (${inr(r.amount)}): ${r.url}`) ?? null });
          }}>
            <Field label="Booking"><select name="b">{open.map((b) => <option key={b.id} value={b.id}>{b.reference} · {b.guest} · due {inr(b.due)}</option>)}</select></Field>
            <div className="form-2">
              <Field label="Amount"><select value={kind} onChange={(e) => setKind(e.target.value)}><option value="advance">Advance set on booking</option><option value="balance">Full balance due</option><option value="other">Custom amount</option></select></Field>
              <Field label="Custom ₹"><input name="custom" type="number" min={1} step="any" required={kind === "other"} disabled={kind !== "other"} placeholder="Only for custom" /></Field>
            </div>
            <p className="info"><Ic n="info" /><span>{connected ? "This creates a payment page for the guest and marks the booking paid by itself when the payment arrives." : "Razorpay isn't connected, so the page shows the amount and your contact details instead of a pay button."}</span></p>
            <FormFoot onCancel={() => setOpen(null)} submit="Create link" icon="link" busy={busy === "payment.link"} />
          </form>
        ) : <p className="empty">No booking has money due.</p>}
      </Modal>

      <Modal open={refund !== null} onClose={() => setRefund(null)} eyebrow={refund && `${refund.reference} · ${refund.guest}`} title="Refund a payment">
        {refund && (
          <form className="form" onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            if (await run("payments.refund", { paymentId: refund.paymentId, amountRupees: f.get("amount"), reason: f.get("reason") }, "Refund recorded")) setRefund(null);
          }}>
            <Field label="Amount ₹" hint={`Up to ${inr(refund.refundable)}`}><input name="amount" type="number" min={1} step="0.01" max={refund.refundable / 100} defaultValue={refund.refundable / 100} required data-autofocus /></Field>
            <Field label="Reason"><input name="reason" required minLength={3} maxLength={300} placeholder="e.g. Cancelled within the free period" /></Field>
            <p className="info"><Ic n="info" /><span>{refund.shown.startsWith("pay_") ? "Razorpay returns the money to the guest's original payment method." : "This payment was taken outside Razorpay. Return the money yourself; this records it."}</span></p>
            <FormFoot onCancel={() => setRefund(null)} submit="Refund" icon="refresh" busy={busy === "payments.refund"} />
          </form>
        )}
      </Modal>
    </div>
  );
}
