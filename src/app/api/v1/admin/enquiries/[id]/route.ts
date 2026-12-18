import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { enquiryStatus, setEnquiryStatus } from "@/server/services/admin-inbox";

export const PATCH = adminRoute<{ id: string }>("notifications.view", async (req, { params, actor }) => {
  const { status } = await body(req, enquiryStatus);
  await setEnquiryStatus((await params).id, status, actor);
  return ok({ status });
});
