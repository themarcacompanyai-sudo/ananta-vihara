import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { notFound } from "@/server/errors";
import { omit } from "@/lib/omit";
import { guestDetail, guestUpdateSchema, updateGuest } from "@/server/services/admin-ops";

export const GET = adminRoute<{ id: string }>("guests.view", async (_req, { params, staff }) => {
  const g = await guestDetail((await params).id);
  if (!g) throw notFound("Guest");
  if (staff.permissions.has("payments.view")) return ok(g);
  return ok({ ...g, bookings: g.bookings.map((b) => omit(b, "total_paise")) });
}, { write: false });

export const PUT = adminRoute<{ id: string }>("guests.manage", async (req, { params, actor }) => {
  await updateGuest((await params).id, await body(req, guestUpdateSchema), actor);
  return ok({ saved: true });
});
