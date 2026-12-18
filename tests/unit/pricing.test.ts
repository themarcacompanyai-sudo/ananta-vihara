import { describe, expect, it } from "vitest";
import { cancellationRefund, quote, PricingError, type PricingSettings } from "@/lib/domain/pricing";

const room = { base_price_paise: 1_000_000, extra_guest_price_paise: 50_000, base_occupancy: 2, max_adults: 4, max_children: 2, max_occupancy: 5 };
const settings: PricingSettings = { paymentMode: "online_advance", advancePercent: 30, taxEnabled: false, taxPercent: 0, taxLabel: "GST" };
const base = { room, rates: [], checkIn: "2027-01-10", checkOut: "2027-01-11", adults: 2, children: 0, settings, today: "2027-01-01" };

describe("quote", () => {
  it("matches the brief's worked example: ₹10,000 with 30% advance", () => {
    const q = quote(base);
    expect(q.total_paise).toBe(1_000_000);
    expect(q.due_now_paise).toBe(300_000);
    expect(q.balance_at_property_paise).toBe(700_000);
  });

  it("prices each night separately and prefers the highest-priority rate", () => {
    const q = quote({
      ...base,
      checkOut: "2027-01-13",
      rates: [
        { name: "Season", starts_on: "2027-01-01", ends_on: "2027-02-01", price_paise: 1_200_000, min_nights: 1, priority: 1 },
        { name: "Festival", starts_on: "2027-01-11", ends_on: "2027-01-12", price_paise: 2_000_000, min_nights: 1, priority: 5 },
      ],
    });
    expect(q.lines.map((l) => l.rate_name)).toEqual(["Season", "Festival", "Season"]);
    expect(q.subtotal_paise).toBe(4_400_000);
  });

  it("enforces minimum nights from rates", () => {
    expect(() =>
      quote({ ...base, rates: [{ name: "Peak", starts_on: "2027-01-10", ends_on: "2027-01-20", price_paise: 1, min_nights: 2, priority: 0 }] }),
    ).toThrow(PricingError);
  });

  it("charges extra guests above base occupancy", () => {
    const q = quote({ ...base, adults: 3, children: 1, checkOut: "2027-01-12" });
    expect(q.extra_guests).toBe(2);
    expect(q.extra_guest_total_paise).toBe(2 * 50_000 * 2);
  });

  it("rejects over-capacity and invalid dates", () => {
    expect(() => quote({ ...base, adults: 5 })).toThrow(/at most 4 adults/);
    expect(() => quote({ ...base, adults: 4, children: 2 })).toThrow(/at most 5 guests/);
    expect(() => quote({ ...base, checkOut: "2027-01-10" })).toThrow(/after check-in/);
    expect(() => quote({ ...base, today: "2027-01-11" })).toThrow(/past/);
  });

  it("applies tax after discount and caps coupons", () => {
    const q = quote({
      ...base,
      settings: { ...settings, taxEnabled: true, taxPercent: 5 },
      coupon: { code: "PILGRIM", kind: "percent", value: 50, max_discount_paise: 200_000, min_nights: 1, valid_from: null, valid_to: null, usage_limit: null, used_count: 0, active: true },
    });
    expect(q.discount_paise).toBe(200_000);
    expect(q.tax_paise).toBe(40_000);
    expect(q.total_paise).toBe(840_000);
  });

  it("rejects expired or exhausted coupons", () => {
    const c = { code: "X", kind: "fixed" as const, value: 100, max_discount_paise: null, min_nights: 1, valid_from: null, valid_to: "2026-12-31", usage_limit: null, used_count: 0, active: true };
    expect(() => quote({ ...base, coupon: c })).toThrow(/expired/);
    expect(() => quote({ ...base, coupon: { ...c, valid_to: null, usage_limit: 1, used_count: 1 } })).toThrow(/usage limit/);
  });

  it("rounds the online advance up to a whole rupee and never exceeds the total", () => {
    const q = quote({ ...base, room: { ...room, base_price_paise: 333_333 } });
    expect(q.due_now_paise % 100).toBe(0);
    expect(q.due_now_paise).toBe(100_000);
    expect(quote({ ...base, settings: { ...settings, advancePercent: 100 } }).due_now_paise).toBe(1_000_000);
  });

  it("collects nothing online in pay-at-property mode", () => {
    const q = quote({ ...base, settings: { ...settings, paymentMode: "pay_at_property" } });
    expect(q.due_now_paise).toBe(0);
    expect(q.balance_at_property_paise).toBe(q.total_paise);
  });
});

describe("cancellationRefund", () => {
  const terms = { free_cancellation_hours: 24, refund_percent_within_window: 0, check_in_time: "12:00" };
  const b = { check_in: "2027-01-10", amount_paid_paise: 300_000, amount_refunded_paise: 0 };

  it("refunds in full up to 24h before 12:00 IST check-in", () => {
    // 2027-01-09 12:00 IST = 06:30 UTC → exactly 24h before
    expect(cancellationRefund(b, terms, new Date("2027-01-09T06:30:00Z"))).toMatchObject({ refundable_paise: 300_000, within_free_window: true });
  });

  it("applies the in-window refund percentage after that", () => {
    expect(cancellationRefund(b, terms, new Date("2027-01-09T06:31:00Z"))).toMatchObject({ refundable_paise: 0, within_free_window: false });
    expect(cancellationRefund(b, { ...terms, refund_percent_within_window: 50 }, new Date("2027-01-10T00:00:00Z")).refundable_paise).toBe(150_000);
  });

  it("never refunds more than what is left", () => {
    expect(cancellationRefund({ ...b, amount_refunded_paise: 100_000 }, terms, new Date("2027-01-01T00:00:00Z")).refundable_paise).toBe(200_000);
  });
});
