import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { linkMedia, mediaLinkSchema } from "@/server/services/admin-extras";

export const POST = adminRoute("media.manage", async (req, { actor }) => ok(await linkMedia(await body(req, mediaLinkSchema), actor), { status: 201 }));
