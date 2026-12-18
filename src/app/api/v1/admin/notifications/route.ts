import { adminRoute } from "@/server/admin-route";
import { ok } from "@/server/http";
import { inbox, notificationLog } from "@/server/services/admin-inbox";

export const GET = adminRoute("notifications.view", async (req) => {
  const status = req.nextUrl.searchParams.get("status");
  const [log, box] = await Promise.all([notificationLog(["queued", "sent", "failed", "not_configured"].includes(status ?? "") ? status! : undefined), inbox()]);
  return ok({ notifications: log, ...box });
}, { write: false });
