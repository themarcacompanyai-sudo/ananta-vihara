import { adminRoute } from "@/server/admin-route";
import { ok, query } from "@/server/http";
import { omit } from "@/lib/omit";
import { guestFilterSchema, listGuests } from "@/server/services/admin-ops";

export const GET = adminRoute("guests.view", async (req, { staff }) => {
  const res = await listGuests(query(req, guestFilterSchema));
  if (staff.permissions.has("payments.view")) return ok(res);
  return ok({ ...res, rows: res.rows.map((r) => omit(r, "spent_paise")) });
}, { write: false });
