import { formatDate } from "./dates";
import type { Locale } from "./i18n";
import { formatINR } from "./money";

/** The words the message is built from (Admin → Website content → Booking pop-up). */
export interface RequestWords {
  waHello: string;
  waAsk: string;
  waRef: string;
  waName: string;
  waPhone: string;
  total: string;
  rows: { stay: string; in: string; out: string; guests: string; requests: string; arrival: string };
}

export interface StayRequest {
  reference: string;
  room: string;
  checkIn: string;
  checkOut: string;
  /** Already worded, such as "2 adults, 1 child". */
  guests: string;
  name: string;
  phone: string;
  arrival?: string;
  requests?: string;
  totalPaise: number;
}

// Tamil letters take nine characters each in a link, so a very long note is cut short; the full text stays in the booking.
const NOTE_LIMIT = 300;

/** The booking request as the guest sends it to the property's WhatsApp. Holds no private link or token. */
export function stayRequestMessage(w: RequestWords, r: StayRequest, locale: Locale): string {
  const day = (d: string) => formatDate(d, locale, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  const letters = Array.from((r.requests ?? "").trim());
  const note = letters.length > NOTE_LIMIT ? `${letters.slice(0, NOTE_LIMIT).join("").trimEnd()}…` : letters.join("");
  return [
    w.waHello,
    "",
    `${w.waRef}: ${r.reference}`,
    `${w.rows.stay}: ${r.room}`,
    `${w.rows.in}: ${day(r.checkIn)}`,
    `${w.rows.out}: ${day(r.checkOut)}`,
    `${w.rows.guests}: ${r.guests}`,
    `${w.waName}: ${r.name}`,
    `${w.waPhone}: ${r.phone}`,
    ...(r.arrival ? [`${w.rows.arrival}: ${r.arrival}`] : []),
    ...(note ? [`${w.rows.requests}: ${note}`] : []),
    `${w.total}: ${formatINR(r.totalPaise, locale)}`,
    "",
    w.waAsk,
  ].join("\n");
}

/** Digits for a wa.me link: a plain ten-digit Indian number gets its country code. */
export function waDigits(number: string): string {
  const digits = number.replace(/\D/g, "").replace(/^0(?=\d{10}$)/, "");
  return digits.length === 10 ? `91${digits}` : digits;
}

/** The WhatsApp number as it is written among the contact numbers, so the text always matches the link. */
export function waLabel(number: string, phones: string[]): string {
  return phones.find((p) => waDigits(p) === waDigits(number)) ?? number;
}
