import { addDays, daysBetween, isIsoDate } from "../dates";
import { gstPercent, phoneKey, type ManualMethod } from "./desk";

/** Reading the bookings sheet: used in the browser for the preview and again on the server before saving. */

export const SHEET_COLUMNS = [
  "booking_ref", "guest_name*", "mobile*", "email", "city", "room*", "check_in*", "check_out*", "adults", "children", "rate_per_night*", "gst_percent",
  "total", "advance_paid", "balance_paid", "payment_method", "status", "source", "purpose", "notes", "id_type", "id_file",
] as const;
export const MAX_SHEET_ROWS = 1000;

const EXAMPLES = [
  ["OLD-101", "EXAMPLE - delete this row", "9000000001", "guest@example.com", "Chennai", "Villa", "2026-07-12", "2026-07-14", "5", "1", "5500", "5", "", "5775", "5775", "UPI", "Completed", "Phone", "Nava Tirupati yatra", "", "Aadhaar", "guest-aadhaar.jpg"],
  ["OLD-102", "EXAMPLE - delete this row", "9000000002", "", "Madurai", "Single AC Room", "15-08-2026", "16-08-2026", "2", "0", "3500", "", "", "1838", "1837", "Cash", "Completed", "WhatsApp", "Temple festival", "", "Driving licence", "9000000002.pdf"],
];
const quoteCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export const templateCsv = () => [[...SHEET_COLUMNS], ...EXAMPLES].map((r) => r.map(quoteCell).join(",")).join("\r\n");

export function parseCsv(input: string): string[][] {
  const t = input.replace(/^\uFEFF/, "");
  const first = t.slice(0, t.indexOf("\n") + 1 || undefined);
  const sep = first.split(";").length > first.split(",").length ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (t[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

/** YYYY-MM-DD, DD-MM-YYYY (also / or .), or the day number Excel stores. */
export function sheetDate(value: string): string | null {
  const s = value.trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/);
  let iso = m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : "";
  if (!m && (m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/))) iso = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  if (!m && /^\d{5}(\.\d+)?$/.test(s)) iso = addDays("1899-12-30", Math.floor(Number(s)));
  return iso && isIsoDate(iso) ? iso : null;
}

export type SheetRow = Record<string, string>;
export function sheetRows(cells: string[][]): SheetRow[] {
  const head = (cells[0] ?? []).map((h) => h.toLowerCase().replace(/\*/g, "").trim().replace(/\s+/g, "_"));
  return cells.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, String(r[i] ?? "").trim()])));
}

export interface SheetBooking {
  ref: string; name: string; phone: string; email: string; city: string; roomId: string; checkIn: string; checkOut: string; nights: number; adults: number; children: number;
  rate: number; base: number; taxPercent: number; tax: number; total: number; paid: number; status: "confirmed" | "checked_in" | "checked_out" | "cancelled";
  method: ManualMethod; methodText: string; source: string; purpose: string; notes: string; idType: string;
}

const STATUSES: Record<string, SheetBooking["status"]> = { confirmed: "confirmed", completed: "checked_out", "checked out": "checked_out", cancelled: "cancelled", canceled: "cancelled", "checked in": "checked_in" };
const money = (v = "") => Math.round(Number(v.replace(/[^\d.]/g, "")) * 100) || 0;
const count = (v = "", fallback: number) => (/^\d{1,2}$/.test(v) ? Number(v) : fallback);

/** Checks one row. Money comes back in paise. */
export function readSheetRow(o: SheetRow, rooms: { id: string; name: string }[], today: string): { errors: string[]; booking: SheetBooking | null } {
  const errors: string[] = [];
  const get = (k: string) => o[k] ?? "";
  const phone = phoneKey(get("mobile"));
  if (get("guest_name").length < 2) errors.push("Name missing");
  if (phone.length !== 10) errors.push("Mobile missing or not 10 digits");
  const wanted = get("room").toLowerCase();
  const partial = wanted ? rooms.filter((r) => r.name.toLowerCase().includes(wanted)) : [];
  const room = rooms.find((r) => r.name.toLowerCase() === wanted) ?? (partial.length === 1 ? partial[0] : undefined);
  if (!room) errors.push(wanted ? `Unknown room "${get("room")}"` : "Room missing");
  const [checkIn, checkOut] = [sheetDate(get("check_in")), sheetDate(get("check_out"))];
  if (!checkIn || !checkOut) errors.push("Date not readable (use YYYY-MM-DD or DD-MM-YYYY)");
  else if (checkOut <= checkIn) errors.push("Check-out is before check-in");
  else if (daysBetween(checkIn, checkOut) > 60) errors.push("Longer than 60 nights");
  const rate = money(get("rate_per_night"));
  if (!rate) errors.push("Rate missing");
  const statusText = get("status").toLowerCase();
  if (statusText && !STATUSES[statusText]) errors.push(`Unknown status "${get("status")}"`);
  const email = get("email").toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push("Email not valid");
  if (errors.length || !room || !checkIn || !checkOut) return { errors, booking: null };

  const nights = daysBetween(checkIn, checkOut);
  const base = rate * nights;
  const stated = Number(get("gst_percent").replace("%", ""));
  const percent = get("gst_percent") !== "" && stated >= 0 && stated <= 28 ? stated : gstPercent(rate);
  const total = money(get("total")) || base + Math.round((base * percent) / 100);
  // The sheet's own total wins, so the tax is whatever sits between it and the room price.
  const tax = Math.max(0, total - base);
  const paid = money(get("advance_paid")) + money(get("balance_paid"));
  if (paid > total + 100) errors.push("Paid is more than total");
  const status = STATUSES[statusText] ?? (checkOut <= today ? "checked_out" : "confirmed");
  if (status === "checked_out" && checkOut > addDays(today, 1)) errors.push("Marked completed but check-out is in the future");
  if (status === "checked_in" && (checkIn > today || checkOut < today)) errors.push("Marked checked in but the dates are not now");
  const how = get("payment_method").toLowerCase();
  const method: ManualMethod = /upi|gpay|phonepe|paytm/.test(how) ? "upi_manual" : /bank|neft|imps|transfer/.test(how) ? "bank_transfer" : /card/.test(how) ? "card_terminal" : "cash";
  return {
    errors,
    booking: errors.length ? null : {
      ref: get("booking_ref").slice(0, 60), name: get("guest_name").slice(0, 120), phone, email, city: get("city").slice(0, 80), roomId: room.id, checkIn, checkOut, nights,
      adults: Math.max(1, count(get("adults"), 2)), children: count(get("children"), 0), rate, base: Math.min(base, total), taxPercent: percent, tax, total, paid: Math.min(paid, total), status,
      method, methodText: get("payment_method") || "Not recorded", source: get("source").slice(0, 40), purpose: get("purpose").slice(0, 80), notes: get("notes").slice(0, 1000), idType: get("id_type").slice(0, 40),
    },
  };
}
