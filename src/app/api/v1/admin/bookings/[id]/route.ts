import { z } from "zod";
import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { forbidden, notFound } from "@/server/errors";
import { q } from "@/server/db";
import { audit } from "@/server/services/audit";
import { adminBookingDetail } from "@/server/services/admin-bookings";
import { cancelBooking, changeBookingStatus } from "@/server/services/bookings";
import { onBookingConfirmed } from "@/server/services/post-booking";

export const GET = adminRoute<{ id: string }>("bookings.view", async (_req, { params, staff }) => {
  const d = await adminBookingDetail((await params).id);
  if (!d) throw notFound("Booking");
  // Payment details are financial data: hidden from roles without payments.view.
  if (!staff.permissions.has("payments.view")) return ok({ ...d, payments: [], refunds: [] });
  return ok(d);
}, { write: false });

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("status"), status: z.enum(["confirmed", "checked_in", "checked_out", "no_show"]), note: z.string().max(500).default("") }),
  z.object({ action: z.literal("cancel"), reason: z.string().trim().min(3, "Give a reason").max(500) }),
  z.object({ action: z.literal("notes"), specialRequests: z.string().max(1000) }),
]);

export const PATCH = adminRoute<{ id: string }>("bookings.view", async (req, { params, staff, actor }) => {
  const { id } = await params;
  const input = await body(req, schema);
  if (input.action === "status") {
    const need = input.status === "checked_in" || input.status === "checked_out" ? "frontdesk.checkin" : "bookings.manage";
    if (!staff.permissions.has(need)) throw forbidden();
    await changeBookingStatus(id, input.status, actor, input.note);
    if (input.status === "confirmed") await onBookingConfirmed(id);
    return ok({ status: input.status });
  }
  if (input.action === "cancel") {
    if (!staff.permissions.has("bookings.cancel")) throw forbidden();
    const r = await cancelBooking(id, input.reason, actor);
    return ok({ status: "cancelled", ...r });
  }
  if (!staff.permissions.has("bookings.manage")) throw forbidden();
  const [before] = await q<{ special_requests: string }>(`select special_requests from bookings where id = $1`, [id]);
  if (!before) throw notFound("Booking");
  await q(`update bookings set special_requests = $2 where id = $1`, [id, input.specialRequests]);
  await audit(actor, "booking.notes_updated", "booking", id, { before, after: { special_requests: input.specialRequests } });
  return ok({ saved: true });
});
