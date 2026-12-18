import { adminRoute } from "@/server/admin-route";
import { ok } from "@/server/http";
import { env } from "@/server/env";
import { updateSetting } from "@/server/services/admin-settings";

export const PUT = adminRoute<{ key: string }>("settings.manage", async (req, { params, actor }) => {
  const value = await req.json().catch(() => null);
  await updateSetting((await params).key, value, actor, { production: env().APP_ENV === "production" });
  return ok({ saved: true });
});
