import { env } from "../env";
import { escapeHtml, sendEmail, sendWhatsAppTemplate } from "../notify";
import { getBookingDetails, signedBookingToken } from "./bookings";
import { ensureInvoice, renderInvoicePdf } from "./invoices";
import { getSettings } from "./settings";
import { formatINR } from "@/lib/money";
import { formatDate } from "@/lib/dates";

export function manageBookingUrl(reference: string, bookingId: string): string {
  return `${env().APP_URL}/booking/${encodeURIComponent(reference)}?token=${encodeURIComponent(signedBookingToken(bookingId))}`;
}

/**
 * Side effects after a booking becomes confirmed: invoice + guest notifications.
 * Never throws — a failed email must not undo a confirmed payment. Every
 * attempt (including "not configured") is recorded in notifications.
 */
export async function onBookingConfirmed(bookingId: string): Promise<void> {
  try {
    const [b, s] = await Promise.all([getBookingDetails(bookingId), getSettings()]);
    if (!b) return;
    const invoice = await ensureInvoice(bookingId);
    const link = manageBookingUrl(b.reference, b.id);
    const balance = Math.max(0, b.total_paise - b.amount_paid_paise);

    if (b.guest_email) {
      const pdf = await renderInvoicePdf(invoice.snapshot);
      const rows: [string, string][] = [
        ["Booking reference", b.reference],
        ["Accommodation", b.room_name_en],
        ["Check-in", `${formatDate(b.check_in)} from ${s.booking.check_in_time}`],
        ["Check-out", `${formatDate(b.check_out)} by ${s.booking.check_out_time}`],
        ["Guests", `${b.adults} adult(s)${b.children ? `, ${b.children} child(ren)` : ""}`],
        ["Total", formatINR(b.total_paise)],
        ["Paid", formatINR(b.amount_paid_paise)],
        ["Balance at property", formatINR(balance)],
      ];
      const html = `
<div style="font-family:Georgia,serif;background:#F7F3EA;padding:32px">
  <div style="max-width:560px;margin:auto;background:#fff;border-top:4px solid #C5A46D">
    <div style="background:#123B32;color:#F7F3EA;padding:28px 32px">
      <div style="font-size:24px;letter-spacing:2px">ANANTA VIHARA</div>
      <div style="font-family:Arial,sans-serif;font-size:11px;letter-spacing:3px;color:#C5A46D">THIRUKOLUR TEMPLE STAY</div>
    </div>
    <div style="padding:28px 32px;font-family:Arial,sans-serif;color:#252A26;font-size:14px;line-height:1.6">
      <p style="font-family:Georgia,serif;font-size:20px;color:#123B32">Your stay is confirmed, ${escapeHtml(b.guest_name.split(" ")[0])}.</p>
      <table style="width:100%;border-collapse:collapse">${rows
        .map(([k, v]) => `<tr><td style="padding:6px 0;color:#6b6f6b">${k}</td><td style="padding:6px 0;text-align:right">${escapeHtml(v)}</td></tr>`)
        .join("")}</table>
      <p style="margin-top:24px"><a href="${link}" style="background:#123B32;color:#F7F3EA;padding:12px 20px;text-decoration:none">Manage your booking</a></p>
      <p style="color:#6b6f6b;font-size:12px">${escapeHtml(s.cancellation.summary_en)}</p>
      <p style="color:#6b6f6b;font-size:12px">${escapeHtml(s.property.address_line)}, ${escapeHtml(s.property.locality)} ${escapeHtml(s.property.postal_code)} · ${escapeHtml(s.contact.phones.join(" / "))}</p>
    </div>
  </div>
</div>`;
      const text = [`Your stay at Ananta Vihara is confirmed.`, ...rows.map(([k, v]) => `${k}: ${v}`), `Manage your booking: ${link}`].join("\n");
      await sendEmail(
        "booking_confirmed",
        { to: b.guest_email, subject: `Booking confirmed — ${b.reference}`, html, text, attachments: [{ filename: `${invoice.number}.pdf`, content: Buffer.from(pdf) }] },
        b.id,
      );
    }
    if (b.guest_phone && s.features.whatsapp_notifications) {
      await sendWhatsAppTemplate(
        b.guest_phone,
        env().WHATSAPP_TEMPLATE_BOOKING_CONFIRMED,
        [b.guest_name, b.reference, formatDate(b.check_in), formatDate(b.check_out)],
        b.id,
      );
    }
  } catch (e) {
    console.error("[post-booking] side effects failed", bookingId, e);
  }
}
