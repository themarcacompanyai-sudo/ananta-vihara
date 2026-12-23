import { z } from "zod";
import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { AppError } from "@/server/errors";
import { integrations } from "@/server/env";
import { geminiModel } from "@/server/ai/gemini";
import { briefSchema, draftSchema, outlineSchema, researchSchema } from "@/lib/blog-studio";
import { outline, qualityCheck, research, rewriteSection, saveDraft, studioContext, writeArticle } from "@/server/services/blog-studio";

/** Gemini calls can take a while, grounded research especially. */
export const maxDuration = 300;

const action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("research"), brief: briefSchema }),
  z.object({ action: z.literal("outline"), brief: briefSchema, research: researchSchema }),
  z.object({ action: z.literal("draft"), brief: briefSchema, research: researchSchema, outline: outlineSchema }),
  z.object({
    action: z.literal("section"),
    brief: briefSchema,
    research: researchSchema,
    draft: draftSchema,
    index: z.number().int().min(0).max(20),
    instruction: z.string().trim().max(600).default(""),
  }),
  z.object({ action: z.literal("check"), brief: briefSchema, draft: draftSchema }),
  z.object({ action: z.literal("save"), brief: briefSchema, research: researchSchema, outline: outlineSchema.nullable(), draft: draftSchema }),
]);

/** Categories, existing titles and whether Gemini is configured (the key itself never leaves the server). */
export const GET = adminRoute(
  "ai.generate",
  async () => ok({ ...(await studioContext()), configured: integrations.gemini(), model: geminiModel() }),
  { write: false },
);

/**
 * One step of the AI Blog Studio. Every step is server-side; "save" stores a
 * draft (status "generated") for the editorial review workflow and never
 * publishes. Saving also needs articles.manage.
 */
export const POST = adminRoute("ai.generate", async (req, { staff, actor }) => {
  const a = await body(req, action);
  if (a.action !== "check" && a.action !== "save" && !integrations.gemini())
    throw new AppError("unconfigured", "Gemini is not configured. Add GEMINI_API_KEY to the server environment.", 503);
  switch (a.action) {
    case "research":
      return ok(await research(a.brief, staff.id));
    case "outline":
      return ok(await outline(a.brief, a.research, staff.id, (await studioContext()).titles));
    case "draft":
      return ok(await writeArticle(a.brief, a.research, a.outline, staff.id));
    case "section":
      return ok({ markdown: await rewriteSection(a.brief, a.research, a.draft, a.index, a.instruction, staff.id) });
    case "check":
      return ok(await qualityCheck(a.brief, a.draft));
    case "save":
      if (!staff.permissions.has("articles.manage")) throw new AppError("forbidden", "You need permission to manage articles to save drafts.", 403);
      return ok(await saveDraft({ brief: a.brief, research: a.research, outline: a.outline, draft: a.draft }, staff, actor));
  }
});
