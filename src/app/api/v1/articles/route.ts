import { z } from "zod";
import { ok, query, route } from "@/server/http";
import { listPublishedArticles } from "@/server/services/content";

const schema = z.object({ category: z.string().max(60).optional(), limit: z.coerce.number().int().min(1).max(50).default(12) });

export const GET = route(async (req) => ok(await listPublishedArticles(query(req, schema))));
