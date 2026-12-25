export const BOOKING_STATUSES = [
  "pending_payment",
  "requested",
  "confirmed",
  "checked_in",
  "checked_out",
  "cancelled",
  "expired",
  "no_show",
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

const transitions: Record<BookingStatus, BookingStatus[]> = {
  pending_payment: ["confirmed", "expired", "cancelled"],
  requested: ["pending_payment", "confirmed", "cancelled"],
  confirmed: ["checked_in", "cancelled", "no_show"],
  checked_in: ["checked_out"],
  checked_out: [],
  cancelled: [],
  // Staff may send the link again if the room is still free.
  expired: ["pending_payment"],
  no_show: [],
};

export function canTransition(from: BookingStatus, to: BookingStatus): boolean {
  return transitions[from].includes(to);
}

export function nextStatuses(from: BookingStatus): BookingStatus[] {
  return transitions[from];
}

/** Statuses that occupy inventory. */
export const ACTIVE_STATUSES: BookingStatus[] = ["pending_payment", "requested", "confirmed", "checked_in"];

/** Statuses after which the room is released back to inventory. */
export function releasesInventory(status: BookingStatus): boolean {
  return status === "cancelled" || status === "expired" || status === "no_show";
}

export const STATUS_LABEL: Record<BookingStatus, string> = {
  pending_payment: "Awaiting payment",
  requested: "Requested",
  confirmed: "Confirmed",
  checked_in: "Checked in",
  checked_out: "Checked out",
  cancelled: "Cancelled",
  expired: "Expired",
  no_show: "No-show",
};

export type PaymentStatus = "unpaid" | "partially_paid" | "paid" | "partially_refunded" | "refunded";

export function derivePaymentStatus(totalPaise: number, paidPaise: number, refundedPaise: number): PaymentStatus {
  if (refundedPaise > 0) return refundedPaise >= paidPaise ? "refunded" : "partially_refunded";
  if (paidPaise <= 0) return "unpaid";
  if (paidPaise >= totalPaise) return "paid";
  return "partially_paid";
}
