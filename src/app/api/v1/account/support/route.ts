import { body, ok, route } from "@/server/http";
import { createSupportRequest, supportSchema } from "@/server/services/account";
import { requireUser } from "../_user";

export const POST = route(
  async (req) => {
    const user = await requireUser();
    const id = await createSupportRequest(user, await body(req, supportSchema));
    return ok({ id }, { status: 201 });
  },
  { rate: { bucket: "support", limit: 5, windowSeconds: 600 }, sameOrigin: true },
);
