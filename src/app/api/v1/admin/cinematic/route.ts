import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { AppError } from "@/server/errors";
import { cinematicSaveSchema } from "@/lib/cinematic/schema";
import { getCinematicVersion, getLiveCinematic, listCinematicVersions, saveCinematic } from "@/server/services/cinematic";

/** The live configuration and its history, or one stored version with ?version=N. */
export const GET = adminRoute(
  "cinematic.manage",
  async (req) => {
    const v = req.nextUrl.searchParams.get("version");
    if (v !== null) {
      const n = Number(v);
      if (!Number.isInteger(n) || n < 1) throw new AppError("validation_error", "version must be a positive whole number.", 422);
      return ok(await getCinematicVersion(n));
    }
    const [live, versions] = await Promise.all([getLiveCinematic({ fresh: true }), listCinematicVersions()]);
    return ok({ live, versions });
  },
  { write: false },
);

/** Publish: { baseVersion, note, config }. 409 if someone published first. */
export const PUT = adminRoute("cinematic.manage", async (req, { actor }) => ok(await saveCinematic(await body(req, cinematicSaveSchema), actor)));
