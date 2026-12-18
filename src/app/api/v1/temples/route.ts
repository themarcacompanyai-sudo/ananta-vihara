import { z } from "zod";
import { ok, query, route } from "@/server/http";
import { listPublicTemples } from "@/server/services/content";

const schema = z.object({ category: z.string().max(40).optional(), q: z.string().max(80).optional() });

export const GET = route(async (req) => ok(await listPublicTemples(query(req, schema))));
