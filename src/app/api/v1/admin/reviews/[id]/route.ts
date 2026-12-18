import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { moderateReview, reviewActionSchema } from "@/server/services/admin-extras";

export const PATCH = adminRoute<{ id: string }>("reviews.manage", async (req, { params, actor }) => {
  const { action } = await body(req, reviewActionSchema);
  await moderateReview((await params).id, action, actor);
  return ok({ action });
});
