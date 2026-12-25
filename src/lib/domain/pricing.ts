import { ceilToRupee, percentOf, type Paise } from "../money";
import { dayOfWeek, daysBetween, eachNight, istInstant } from "../dates";
import { gstPercent } from "./desk";

export type PaymentMode = "online_advance" | "online_full" | "pay_at_property" | "manual";

export interface PricingRoom {
  base_price_paise: Paise;
  extra_guest_price_paise: Paise;
  base_occupancy: number;
  max_adults: number;
  max_children: number;
  max_occupancy: number;
  /** Friday and Saturday nights, when no seasonal rate applies. */
  weekend_price_paise?: Paise | null;
  min_nights?: number;
}

export interface PricingRate {
  name: string;
  starts_on: string; // inclusive
  ends_on: string; // exclusive
  price_paise: Paise;
  min_nights: number;
  priority: number;
}

export interface PricingCoupon {
  code: string;
  kind: "percent" | "fixed";
  value: number; // percent (1-100) or paise
  max_discount_paise: Paise | null;
  min_nights: number;
  valid_from: string | null;
  valid_to: string | null;
  usage_limit: number | null;
  used_count: number;
  active: boolean;
}

export interface PricingSettings {
  paymentMode: PaymentMode;
  advancePercent: number;
  taxEnabled: boolean;
  taxPercent: number;
  taxLabel: string;
  /** GST by each night's rate instead of one percentage for all. */
  taxSlabs?: boolean;
}

export interface QuoteInput {
  room: PricingRoom;
  rates: PricingRate[];
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  settings: PricingSettings;
  coupon?: PricingCoupon | null;
  today: string;
  /** Staff may sell a shorter stay than the website allows. */
  ignoreMinNights?: boolean;
}

export interface NightLine {
  date: string;
  price_paise: Paise;
  rate_name: string;
}

export interface Quote {
  nights: number;
  lines: NightLine[];
  room_subtotal_paise: Paise;
  extra_guests: number;
  extra_guest_total_paise: Paise;
  subtotal_paise: Paise;
  discount_paise: Paise;
  coupon_code: string | null;
  taxable_paise: Paise;
  tax_paise: Paise;
  tax_label: string;
  tax_percent: number;
  total_paise: Paise;
  payment_mode: PaymentMode;
  due_now_paise: Paise;
  balance_at_property_paise: Paise;
  advance_percent: number | null;
}

export type QuoteError =
  | { code: "invalid_dates"; message: string }
  | { code: "occupancy"; message: string }
  | { code: "min_nights"; message: string; min_nights: number }
  | { code: "coupon_invalid"; message: string };

export class PricingError extends Error {
  constructor(public readonly detail: QuoteError) {
    super(detail.message);
  }
}

export function validateOccupancy(room: PricingRoom, adults: number, children: number): QuoteError | null {
  if (!Number.isInteger(adults) || adults < 1) return { code: "occupancy", message: "At least one adult is required." };
  if (!Number.isInteger(children) || children < 0) return { code: "occupancy", message: "Invalid number of children." };
  if (adults > room.max_adults) return { code: "occupancy", message: `This room allows at most ${room.max_adults} adults.` };
  if (children > room.max_children) return { code: "occupancy", message: `This room allows at most ${room.max_children} children.` };
  if (adults + children > room.max_occupancy) return { code: "occupancy", message: `This room sleeps at most ${room.max_occupancy} guests.` };
  return null;
}

function rateFor(date: string, rates: PricingRate[]): PricingRate | null {
  let best: PricingRate | null = null;
  for (const r of rates) {
    if (r.starts_on <= date && date < r.ends_on) {
      if (!best || r.priority > best.priority || (r.priority === best.priority && r.starts_on > best.starts_on)) best = r;
    }
  }
  return best;
}

export function couponProblem(c: PricingCoupon, nights: number, today: string): string | null {
  if (!c.active) return "This code is no longer active.";
  if (c.valid_from && today < c.valid_from) return "This code is not valid yet.";
  if (c.valid_to && today > c.valid_to) return "This code has expired.";
  if (c.usage_limit !== null && c.used_count >= c.usage_limit) return "This code has reached its usage limit.";
  if (nights < c.min_nights) return `This code needs a stay of at least ${c.min_nights} nights.`;
  return null;
}

/** Server-side price calculation. The client never supplies prices. */
export function quote(input: QuoteInput): Quote {
  const { room, rates, checkIn, checkOut, adults, children, settings, coupon, today } = input;
  const nights = daysBetween(checkIn, checkOut);
  if (!(nights > 0)) throw new PricingError({ code: "invalid_dates", message: "Check-out must be after check-in." });
  if (checkIn < today) throw new PricingError({ code: "invalid_dates", message: "Check-in cannot be in the past." });

  const occ = validateOccupancy(room, adults, children);
  if (occ) throw new PricingError(occ);

  const lines: NightLine[] = [];
  let minNights = room.min_nights ?? 1;
  for (const date of eachNight(checkIn, checkOut)) {
    const r = rateFor(date, rates);
    if (r) minNights = Math.max(minNights, r.min_nights);
    const weekend = !r && room.weekend_price_paise && [5, 6].includes(dayOfWeek(date));
    lines.push({ date, price_paise: r ? r.price_paise : weekend ? room.weekend_price_paise! : room.base_price_paise, rate_name: r ? r.name : weekend ? "Weekend rate" : "Standard rate" });
  }
  if (nights < minNights && !input.ignoreMinNights) {
    throw new PricingError({ code: "min_nights", message: `A minimum stay of ${minNights} nights applies to these dates.`, min_nights: minNights });
  }

  const roomSubtotal = lines.reduce((s, l) => s + l.price_paise, 0);
  const extraGuests = Math.max(0, adults + children - room.base_occupancy);
  const extraTotal = extraGuests * room.extra_guest_price_paise * nights;
  const subtotal = roomSubtotal + extraTotal;

  let discount = 0;
  if (coupon) {
    const problem = couponProblem(coupon, nights, today);
    if (problem) throw new PricingError({ code: "coupon_invalid", message: problem });
    discount = coupon.kind === "percent" ? percentOf(subtotal, coupon.value) : coupon.value;
    if (coupon.max_discount_paise !== null) discount = Math.min(discount, coupon.max_discount_paise);
    discount = Math.min(discount, subtotal);
  }

  const taxable = subtotal - discount;
  let tax = 0;
  let taxPercent = 0;
  if (settings.taxEnabled && settings.taxSlabs) {
    // Each night is taxed at its own slab, on its share of the discounted price.
    const perNight = lines.map((l) => l.price_paise + extraGuests * room.extra_guest_price_paise);
    tax = Math.round(perNight.reduce((sum, night) => sum + (night * (subtotal ? taxable / subtotal : 0) * gstPercent(night)) / 100, 0));
    taxPercent = Math.max(...perNight.map(gstPercent));
  } else if (settings.taxEnabled) {
    tax = percentOf(taxable, settings.taxPercent);
    taxPercent = settings.taxPercent;
  }
  const total = taxable + tax;

  let dueNow = 0;
  if (settings.paymentMode === "online_full") dueNow = total;
  else if (settings.paymentMode === "online_advance") dueNow = Math.min(total, ceilToRupee(percentOf(total, settings.advancePercent)));

  return {
    nights,
    lines,
    room_subtotal_paise: roomSubtotal,
    extra_guests: extraGuests,
    extra_guest_total_paise: extraTotal,
    subtotal_paise: subtotal,
    discount_paise: discount,
    coupon_code: coupon && discount > 0 ? coupon.code : null,
    taxable_paise: taxable,
    tax_paise: tax,
    tax_label: settings.taxLabel,
    tax_percent: taxPercent,
    total_paise: total,
    payment_mode: settings.paymentMode,
    due_now_paise: dueNow,
    balance_at_property_paise: total - dueNow,
    advance_percent: settings.paymentMode === "online_advance" ? settings.advancePercent : null,
  };
}

export interface CancellationTerms {
  free_cancellation_hours: number;
  refund_percent_within_window: number;
  check_in_time: string;
}

/** Refund owed if a booking is cancelled at `now`. */
export function cancellationRefund(
  booking: { check_in: string; amount_paid_paise: Paise; amount_refunded_paise: Paise },
  terms: CancellationTerms,
  now: Date,
): { refundable_paise: Paise; within_free_window: boolean; hours_before_check_in: number } {
  const checkInAt = istInstant(booking.check_in, terms.check_in_time);
  const hours = (checkInAt.getTime() - now.getTime()) / 3_600_000;
  const free = hours >= terms.free_cancellation_hours;
  const net = Math.max(0, booking.amount_paid_paise - booking.amount_refunded_paise);
  const refundable = free ? net : percentOf(net, terms.refund_percent_within_window);
  return { refundable_paise: refundable, within_free_window: free, hours_before_check_in: Math.round(hours * 10) / 10 };
}
