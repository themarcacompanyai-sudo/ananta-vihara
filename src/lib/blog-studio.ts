import { z } from "zod";

/** What kind of article the studio is writing. Factual types need stronger sourcing (see blog-quality). */
export const ARTICLE_TYPES = [
  { id: "temple-guide", label: "Temple guide" },
  { id: "festival-guide", label: "Festival guide" },
  { id: "pilgrimage-itinerary", label: "Pilgrimage itinerary" },
  { id: "nearby-attraction", label: "Nearby attraction" },
  { id: "travel-planning", label: "Travel planning guide" },
  { id: "visitor-information", label: "Accommodation and visitor information" },
] as const;
export type ArticleType = (typeof ARTICLE_TYPES)[number]["id"];

const text = (max: number) => z.string().trim().max(max);

export const briefSchema = z.object({
  category: z.string().regex(/^[a-z0-9-]+$/).max(60),
  primaryKeyword: text(80).min(2, "Enter a primary keyword."),
  secondaryKeywords: z.array(text(60)).max(8).default([]),
  language: z.enum(["en", "en+ta"]).default("en"),
  articleType: z.enum(ARTICLE_TYPES.map((t) => t.id) as [ArticleType, ...ArticleType[]]),
  destination: text(120).default(""),
  /** Facts the editor has already verified, and anything the article must cover. */
  notes: text(6000).default(""),
  grounding: z.boolean().default(true),
});
export type Brief = z.infer<typeof briefSchema>;

export const sourceSchema = z.object({ url: z.string().url().max(2000), title: text(300).default("") });
export type Source = z.infer<typeof sourceSchema>;

export const researchSchema = z.object({
  notes: text(20000),
  sources: z.array(sourceSchema).max(20),
  queries: z.array(text(300)).max(20).default([]),
  grounded: z.boolean().default(false),
});
export type Research = z.infer<typeof researchSchema>;

export const outlineSchema = z.object({
  title: text(160).min(1),
  seoTitle: text(120).default(""),
  metaDescription: text(320).default(""),
  slug: text(100).default(""),
  excerpt: text(600).default(""),
  sections: z
    .array(z.object({ heading: text(160).min(1), level: z.union([z.literal(2), z.literal(3)]).default(2), purpose: text(400).default("") }))
    .min(2)
    .max(14),
  faqQuestions: z.array(text(240)).max(8).default([]),
});
export type Outline = z.infer<typeof outlineSchema>;

const faqSchema = z.object({ q: text(300), a: text(1500) });
export const draftSchema = z.object({
  title: text(160),
  seoTitle: text(120),
  metaDescription: text(320),
  slug: text(100),
  excerpt: text(600),
  body: text(40000),
  faqs: z.array(faqSchema).max(10).default([]),
  internalLinks: z.array(text(200)).max(10).default([]),
  imageSuggestions: z.array(z.object({ description: text(400), alt: text(200) })).max(8).default([]),
  sources: z.array(sourceSchema).max(20).default([]),
  ta: z
    .object({
      title: text(200).default(""),
      seoTitle: text(160).default(""),
      metaDescription: text(400).default(""),
      excerpt: text(800).default(""),
      body: text(60000).default(""),
      faqs: z.array(faqSchema).max(10).default([]),
    })
    .nullable()
    .default(null),
});
export type Draft = z.infer<typeof draftSchema>;

/** Splits a Markdown body into its H2 sections (the text before the first H2 is the lead). */
export function splitSections(body: string): { lead: string; sections: Array<{ heading: string; markdown: string }> } {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  const sections: Array<{ heading: string; markdown: string }> = [];
  const lead: string[] = [];
  let cur: { heading: string; lines: string[] } | null = null;
  for (const line of lines) {
    const m = /^##\s+(.+?)\s*#*\s*$/.exec(line);
    if (m && !line.startsWith("###")) {
      if (cur) sections.push({ heading: cur.heading, markdown: cur.lines.join("\n").trim() });
      cur = { heading: m[1], lines: [line] };
    } else if (cur) cur.lines.push(line);
    else lead.push(line);
  }
  if (cur) sections.push({ heading: cur.heading, markdown: cur.lines.join("\n").trim() });
  return { lead: lead.join("\n").trim(), sections };
}

/** Replaces one H2 section (matched by position) with new Markdown that starts with its own ## heading. */
export function replaceSection(body: string, index: number, markdown: string): string {
  const { lead, sections } = splitSections(body);
  if (index < 0 || index >= sections.length) return body;
  const next = markdown.trim().startsWith("## ") ? markdown.trim() : `## ${sections[index].heading}\n\n${markdown.trim()}`;
  sections[index] = { heading: sections[index].heading, markdown: next };
  return [lead, ...sections.map((s) => s.markdown)].filter(Boolean).join("\n\n");
}

/** A URL slug from a title. */
export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90)
    .replace(/-+$/g, "");
}
