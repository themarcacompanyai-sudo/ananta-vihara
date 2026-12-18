import { z } from "zod";
import { body, ok, route } from "@/server/http";
import { setTempleSaved } from "@/server/services/account";
import { requireUser } from "../_user";

const schema = z.object({ slug: z.string().max(120), saved: z.boolean() });

export const POST = route(
  async (req) => {
    const user = await requireUser();
    const { slug, saved } = await body(req, schema);
    await setTempleSaved(user, slug, saved);
    return ok({ saved });
  },
  { rate: { bucket: "saved-temples", limit: 60, windowSeconds: 600 }, sameOrigin: true },
);
