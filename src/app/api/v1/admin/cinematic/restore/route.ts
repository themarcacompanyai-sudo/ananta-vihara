import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { cinematicRestoreSchema } from "@/lib/cinematic/schema";
import { restoreCinematic } from "@/server/services/cinematic";

/** Make an earlier version live again: { version, baseVersion }. Creates a new version. */
export const POST = adminRoute("cinematic.manage", async (req, { actor }) => ok(await restoreCinematic(await body(req, cinematicRestoreSchema), actor), { status: 201 }));
