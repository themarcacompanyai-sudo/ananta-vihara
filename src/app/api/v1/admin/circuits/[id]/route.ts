import { z } from "zod";
import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { setCircuitStatus } from "@/server/services/admin-extras";

export const PATCH = adminRoute<{ id: string }>("planner.manage", async (req, { params, actor }) => {
  const { status } = await body(req, z.object({ status: z.enum(["draft", "published", "archived"]) }));
  await setCircuitStatus((await params).id, status, actor);
  return ok({ status });
});
