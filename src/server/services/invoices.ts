import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { q, q1 } from "../db";
import { isUniqueViolation } from "../db";
import { getSettings } from "./settings";
import { getBookingDetails } from "./bookings";
import { formatDate } from "@/lib/dates";
import type { Quote } from "@/lib/domain/pricing";

export interface InvoiceSnapshot {
  number: string;
  issued_at: string;
  seller: { name: string; address: string; gstin: string | null; email: string; phone: string };
  guest: { name: string; email: string | null; phone: string | null };
  booking: { reference: string; room: string; check_in: string; check_out: string; nights: number; adults: number; children: number };
  quote: Quote;
  amount_paid_paise: number;
  amount_refunded_paise: number;
  balance_paise: number;
  footer: string;
}

/** Issues the booking's invoice once; returns the existing one on repeat calls. */
export async function ensureInvoice(bookingId: string): Promise<{ id: string; number: string; snapshot: InvoiceSnapshot }> {
  const existing = await q1<{ id: string; number: string; snapshot: InvoiceSnapshot }>(
    `select id, number, snapshot from invoices where booking_id = $1 and voided_at is null`,
    [bookingId],
  );
  if (existing) return existing;
  const [b, s] = await Promise.all([getBookingDetails(bookingId), getSettings()]);
  if (!b) throw new Error("booking not found");
  const [{ n }] = await q<{ n: number }>(`select nextval('invoice_number_seq')::int as n`);
  const number = `${s.invoice.prefix}-${new Date().getFullYear()}-${n}`;
  const snapshot: InvoiceSnapshot = {
    number,
    issued_at: new Date().toISOString(),
    seller: {
      name: s.invoice.legal_name,
      address: `${s.property.address_line}, ${s.property.locality}, ${s.property.region} ${s.property.postal_code}`,
      gstin: s.tax.gstin,
      email: s.contact.email,
      phone: s.contact.phones[0] ?? "",
    },
    guest: { name: b.guest_name, email: b.guest_email, phone: b.guest_phone },
    booking: { reference: b.reference, room: b.room_name_en, check_in: b.check_in, check_out: b.check_out, nights: b.nights, adults: b.adults, children: b.children },
    quote: b.price_breakdown,
    amount_paid_paise: b.amount_paid_paise,
    amount_refunded_paise: b.amount_refunded_paise,
    balance_paise: Math.max(0, b.total_paise - b.amount_paid_paise),
    footer: s.invoice.footer_note,
  };
  try {
    const [row] = await q<{ id: string }>(`insert into invoices (booking_id, number, snapshot) values ($1,$2,$3) returning id`, [
      bookingId, number, JSON.stringify(snapshot),
    ]);
    return { id: row.id, number, snapshot };
  } catch (e) {
    if (!isUniqueViolation(e)) throw e;
    return (await q1<{ id: string; number: string; snapshot: InvoiceSnapshot }>(
      `select id, number, snapshot from invoices where booking_id = $1 and voided_at is null`,
      [bookingId],
    ))!;
  }
}

const rs = (paise: number) => `Rs. ${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Renders an invoice snapshot to PDF (English; standard fonts). */
export async function renderInvoicePdf(inv: InvoiceSnapshot): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Invoice ${inv.number}`);
  const page = pdf.addPage([595, 842]);
  const serif = await pdf.embedFont(StandardFonts.TimesRoman);
  const serifBold = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const sans = await pdf.embedFont(StandardFonts.Helvetica);
  const sansBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const forest = rgb(0.07, 0.23, 0.2);
  const gold = rgb(0.77, 0.64, 0.43);
  const ink = rgb(0.15, 0.16, 0.15);

  page.drawRectangle({ x: 0, y: 762, width: 595, height: 80, color: forest });
  page.drawText("ANANTA VIHARA", { x: 40, y: 800, size: 24, font: serifBold, color: rgb(0.97, 0.95, 0.92) });
  page.drawText("THIRUKOLUR TEMPLE STAY", { x: 40, y: 782, size: 8, font: sans, color: gold });
  page.drawText("INVOICE", { x: 470, y: 800, size: 14, font: sansBold, color: gold });

  let y = 730;
  const line = (label: string, value: string, x = 40, bold = false) => {
    page.drawText(label, { x, y, size: 9, font: sans, color: rgb(0.4, 0.42, 0.4) });
    page.drawText(value, { x: x + 110, y, size: 9, font: bold ? sansBold : sans, color: ink });
    y -= 15;
  };
  line("Invoice number", inv.number, 40, true);
  line("Issued", formatDate(inv.issued_at.slice(0, 10)));
  line("Booking reference", inv.booking.reference, 40, true);
  y -= 6;
  page.drawText("Billed to", { x: 40, y, size: 11, font: serifBold, color: forest });
  y -= 16;
  line("Guest", inv.guest.name);
  if (inv.guest.email) line("Email", inv.guest.email);
  if (inv.guest.phone) line("Phone", inv.guest.phone);
  y -= 6;
  page.drawText("Stay", { x: 40, y, size: 11, font: serifBold, color: forest });
  y -= 16;
  line("Accommodation", inv.booking.room);
  line("Check-in", formatDate(inv.booking.check_in));
  line("Check-out", formatDate(inv.booking.check_out));
  line("Guests", `${inv.booking.adults} adult(s)${inv.booking.children ? `, ${inv.booking.children} child(ren)` : ""}`);

  y -= 10;
  page.drawLine({ start: { x: 40, y }, end: { x: 555, y }, thickness: 0.6, color: gold });
  y -= 18;
  const row = (label: string, amount: string, bold = false) => {
    page.drawText(label, { x: 40, y, size: 10, font: bold ? sansBold : sans, color: ink });
    const w = (bold ? sansBold : sans).widthOfTextAtSize(amount, 10);
    page.drawText(amount, { x: 555 - w, y, size: 10, font: bold ? sansBold : sans, color: ink });
    y -= 16;
  };
  for (const l of inv.quote.lines) row(`${formatDate(l.date)} — ${l.rate_name}`, rs(l.price_paise));
  if (inv.quote.extra_guest_total_paise) row(`Extra guests (${inv.quote.extra_guests})`, rs(inv.quote.extra_guest_total_paise));
  if (inv.quote.discount_paise) row(`Discount${inv.quote.coupon_code ? ` (${inv.quote.coupon_code})` : ""}`, `- ${rs(inv.quote.discount_paise)}`);
  if (inv.quote.tax_paise) row(`${inv.quote.tax_label} @ ${inv.quote.tax_percent}%`, rs(inv.quote.tax_paise));
  page.drawLine({ start: { x: 300, y: y + 6 }, end: { x: 555, y: y + 6 }, thickness: 0.4, color: rgb(0.8, 0.8, 0.8) });
  row("Total", rs(inv.quote.total_paise), true);
  row("Paid", rs(inv.amount_paid_paise));
  if (inv.amount_refunded_paise) row("Refunded", rs(inv.amount_refunded_paise));
  row("Balance due at property", rs(inv.balance_paise), true);

  y -= 20;
  page.drawText(inv.seller.name, { x: 40, y, size: 10, font: serifBold, color: forest });
  y -= 13;
  page.drawText(inv.seller.address, { x: 40, y, size: 8, font: sans, color: ink });
  y -= 12;
  page.drawText(`${inv.seller.phone}  ·  ${inv.seller.email}${inv.seller.gstin ? `  ·  GSTIN ${inv.seller.gstin}` : ""}`, { x: 40, y, size: 8, font: sans, color: ink });
  page.drawText(inv.footer, { x: 40, y: 40, size: 9, font: serif, color: forest });
  return pdf.save();
}
