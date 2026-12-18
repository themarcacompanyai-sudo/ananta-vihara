import { ok, route } from "@/server/http";
import { notFound } from "@/server/errors";
import { getPublishedArticle } from "@/server/services/content";

export const GET = route<{ slug: string }>(async (_req, { params }) => {
  const a = await getPublishedArticle((await params).slug);
  if (!a) throw notFound("Article");
  return ok(a);
});
