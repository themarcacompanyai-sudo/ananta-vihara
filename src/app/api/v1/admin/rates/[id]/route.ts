import { z } from "zod";
import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { setRateActive } from "@/server/services/inventory";

export const PATCH = adminRoute<{ id: string }>("rates.manage", async (req, { params, actor }) => {
  const { active } = await body(req, z.object({ active: z.boolean() }));
  await setRateActive((await params).id, active, actor);
  return ok({ active });
});
