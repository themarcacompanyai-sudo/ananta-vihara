import { adminRoute } from "@/server/admin-route";
import { ok, query } from "@/server/http";
import { auditFilterSchema, listAudit } from "@/server/services/admin-inbox";

export const GET = adminRoute("audit.view", async (req) => ok(await listAudit(query(req, auditFilterSchema))), { write: false });
