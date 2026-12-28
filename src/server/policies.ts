import "server-only";
import type { Settings } from "./services/settings";

export const POLICY_SLUGS = ["cancellation", "terms", "privacy"] as const;
export type PolicySlug = (typeof POLICY_SLUGS)[number];

/**
 * Policy text is generated from the live settings so it can never disagree
 * with what the booking engine actually enforces. Wording is a draft for the
 * owner (and their adviser) to approve before launch — see PROJECT_STATUS.md.
 */
export function policyDocument(slug: PolicySlug, s: Settings): { title: string; sections: { h: string; p: string[] }[] } {
  const c = s.contact;
  const contactLine = `${c.phones.join(" / ")}${c.email ? ` · ${c.email}` : ""}`;
  const pay = s.payment;
  const payText =
    pay.mode === "online_advance"
      ? `An advance of ${pay.advance_percent}% of the total is paid online when you book. The balance is payable at the property.`
      : pay.mode === "online_full"
        ? "The full amount is paid online when you book."
        : pay.mode === "pay_at_property"
          ? "Bookings are made as requests and confirmed by our team. Payment is collected at the property."
          : "Payment arrangements are confirmed by our team when the booking is made.";

  if (slug === "cancellation")
    return {
      title: "Cancellation policy",
      sections: [
        { h: "Summary", p: [s.cancellation.summary_en] },
        {
          h: "Cancelling before arrival",
          p: [
            `You can cancel free of charge up to ${s.cancellation.free_cancellation_hours} hours before the check-in time (${s.booking.check_in_time} IST on your arrival date). Any amount you have paid is refunded in full to the original payment method.`,
            s.cancellation.refund_percent_within_window > 0
              ? `Within ${s.cancellation.free_cancellation_hours} hours of check-in, ${s.cancellation.refund_percent_within_window}% of the amount paid is refunded.`
              : `Within ${s.cancellation.free_cancellation_hours} hours of check-in, refunds are at the discretion of the management.`,
            "You can cancel from your booking page (the private link in your confirmation email) or by contacting us.",
          ],
        },
        { h: "Refund timing", p: ["Refunds are initiated by our team after the cancellation is received. Banks typically take 5–7 working days to credit the amount."] },
        { h: "No-shows", p: ["If you do not arrive and have not cancelled, the booking may be treated as cancelled without refund."] },
        { h: "Unpaid holds", p: [`When you start an online payment, the room is held for ${s.booking.hold_minutes} minutes. If payment is not completed, the hold is released automatically and nothing is charged.`] },
        { h: "Contact", p: [contactLine] },
      ],
    };
  if (slug === "terms")
    return {
      title: "Terms & conditions",
      sections: [
        { h: "Bookings", p: ["A booking is confirmed only when you receive a confirmation with a booking reference. Prices are calculated by our booking system for your exact dates and party size and are shown before you pay.", payText] },
        { h: "Check-in and check-out", p: [`Check-in is from ${s.booking.check_in_time} and check-out is by ${s.booking.check_out_time} (IST).`, ...s.house_rules.items_en] },
        { h: "Occupancy", p: ["Each accommodation has a maximum occupancy shown on its page. Additional guests beyond that limit cannot be accommodated."] },
        { h: "Payments", p: [`Online payments are processed securely by Razorpay. We never receive or store your card details. Amounts are in Indian Rupees${s.tax.enabled ? `, including ${s.tax.label} at ${s.tax.percent}%` : ""}.`] },
        { h: "Travel information", p: ["Temple information, festival dates, distances and itineraries on this website are provided for guidance. Temple timings and festival schedules can change; please confirm with the temple before travelling. Estimated travel times are not guaranteed."] },
        { h: "AI assistant", p: ["The Ananta AI assistant answers from our verified information but can make mistakes. It cannot make or change bookings on your behalf; bookings are only made through the booking pages."] },
        { h: "Contact", p: [contactLine] },
      ],
    };
  return {
    title: "Privacy policy",
    sections: [
      { h: "What we collect", p: ["When you book or contact us we collect your name, email address, mobile number and city, your stay dates, guests and any special requests. When you use the journey planner we collect your name, mobile number, email address and the trip you describe. Payment is handled by Razorpay; we receive only the payment reference and status, never card or bank details."] },
      { h: "How we use it", p: ["To manage your booking, prepare your journey plan, send confirmations and invoices, contact you about your stay or journey, and meet our legal and accounting obligations. We do not sell your information."] },
      { h: "Messages", p: ["Booking confirmations are sent by email and, where enabled, WhatsApp. We do not send marketing messages without your consent."] },
      { h: "Website analytics", p: ["We record anonymous page views (page, language, referring website) without cookies and without storing your IP address. If Google Analytics is enabled, it is used to understand how visitors use the site."] },
      { h: "AI assistant", p: ["Messages you send to the Ananta AI assistant are processed by our AI provider to generate a reply and are logged for quality and safety. Please do not share payment or identity documents in the chat."] },
      { h: "Your booking link", p: ["Your booking page is protected by a private link. Keep it to yourself; anyone with the link can view the booking. A journey plan has its own link too, which shows your name and the plan but not your mobile number or email."] },
      { h: "Retention and your rights", p: ["Booking and invoice records are kept as required for accounting and tax purposes. You can ask us to access, correct or delete your personal information where the law allows by contacting us."] },
      { h: "Contact", p: [contactLine] },
    ],
  };
}

