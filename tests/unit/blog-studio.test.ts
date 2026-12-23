import { describe, expect, it } from "vitest";
import { checkDraft, headings, shingles, similarity, words, type DraftForCheck } from "@/lib/blog-quality";
import { briefSchema, replaceSection, slugify, splitSections } from "@/lib/blog-studio";

const para = (topic: string, n: number) =>
  Array.from(
    { length: n },
    (_, i) =>
      `Visitors who reach ${topic} by bus from Tirunelveli usually walk the last stretch, and paragraph ${i} explains the route, where to leave footwear, how crowds change on weekends and what the priests ask of guests during the morning rituals.`,
  ).join(" ");

function goodDraft(over: Partial<DraftForCheck> = {}): DraftForCheck {
  const kw = "thirukolur temple";
  const body = [
    `A visit to the Thirukolur temple is quiet and unhurried. ${para("the Thirukolur temple", 4)}`,
    `## Getting to the Thirukolur temple\n\n${para("Thirukolur", 6)}`,
    `## What to expect inside\n\n${para("the shrine", 6)}\n\n### Dress and conduct\n\n${para("the inner hall", 3)}`,
    `## Planning your day\n\n${para("the village", 6)}`,
  ].join("\n\n");
  return {
    title: "Visiting the Thirukolur temple",
    seoTitle: "Thirukolur temple: a visitor's guide",
    metaDescription: "How to reach the Thirukolur temple, what to expect inside, dress and conduct, and how to plan a calm morning visit from Ananta Vihara.",
    slug: "thirukolur-temple-visitor-guide",
    excerpt: "A practical guide to visiting the Thirukolur temple: getting there, what to expect inside and how to plan your day.",
    body,
    primaryKeyword: kw,
    secondaryKeywords: ["Nava Tirupati"],
    articleType: "temple-guide",
    faqs: [
      { q: "Where is it?", a: "In Thirukolur village." },
      { q: "What should I wear?", a: "Traditional, modest clothing." },
      { q: "Can I take photos?", a: "Ask the temple staff first." },
    ],
    internalLinks: ["/temples", "/journey-planner"],
    sources: [
      { url: "https://hrce.tn.gov.in/", title: "HR&CE" },
      { url: "https://thoothukudi.nic.in/", title: "District" },
    ],
    ...over,
  };
}

const status = (d: DraftForCheck, id: string, ctx?: Parameters<typeof checkDraft>[1]) => checkDraft(d, ctx).checks.find((c) => c.id === id)?.status;

describe("blog quality checks", () => {
  it("passes a complete, sourced draft without blocking", () => {
    const r = checkDraft(goodDraft());
    expect(r.blocking).toBe(false);
    expect(r.checks.filter((c) => c.status === "fail")).toEqual([]);
    expect(r.score).toBeGreaterThan(70);
  });

  it("blocks a temple guide with fewer than two sources", () => {
    expect(status(goodDraft({ sources: [{ url: "https://hrce.tn.gov.in/" }] }), "sources")).toBe("fail");
    // Travel advice needs only one, and missing sources only warn.
    expect(status(goodDraft({ articleType: "travel-planning", sources: [] }), "sources")).toBe("warn");
  });

  it("ignores non-HTTPS sources", () => {
    expect(status(goodDraft({ sources: [{ url: "http://a.example" }, { url: "http://b.example" }] }), "sources")).toBe("fail");
  });

  it("flags unsourced times, years and distances", () => {
    const d = goodDraft({ body: goodDraft().body + "\n\nDarshan opens at 6:30 am and the town is 12 km away.", sources: [], articleType: "travel-planning" });
    expect(status(d, "specifics")).toBe("fail");
    expect(status(goodDraft({ body: d.body }), "specifics")).toBe("warn");
  });

  it("checks heading hierarchy", () => {
    expect(status(goodDraft({ body: "# Title\n\n" + goodDraft().body }), "headings")).toBe("fail");
    expect(status(goodDraft({ body: goodDraft().body + "\n\n#### Too deep\n\ntext" }), "headings")).toBe("fail");
    expect(status(goodDraft({ body: "### Starts low\n\n" + goodDraft().body }), "headings")).toBe("fail");
  });

  it("rejects bad or taken slugs", () => {
    expect(status(goodDraft({ slug: "Not A Slug" }), "slug")).toBe("fail");
    expect(status(goodDraft(), "slug", { takenSlugs: ["thirukolur-temple-visitor-guide"] })).toBe("fail");
  });

  it("warns on keyword stuffing", () => {
    const stuffed = goodDraft().body + "\n\n" + Array(30).fill("Thirukolur temple Thirukolur temple.").join(" ");
    expect(checkDraft(goodDraft({ body: stuffed })).checks.find((c) => c.id === "keyword")?.detail).toMatch(/stuffing/);
  });

  it("blocks empty FAQ answers and short articles", () => {
    expect(status(goodDraft({ faqs: [{ q: "Q?", a: "" }] }), "faq-empty")).toBe("fail");
    expect(status(goodDraft({ body: "## One\n\nShort." }), "length")).toBe("fail");
  });

  it("detects duplicates of existing articles", () => {
    const d = goodDraft();
    expect(status(d, "duplicate", { existing: [{ slug: "old", title: "Other", body: d.body }] })).toBe("fail");
    expect(status(d, "duplicate", { existing: [{ slug: "old", title: "Other", body: para("Madurai", 20) }] })).not.toBe("fail");
  });

  it("notices stock AI phrasing", () => {
    const d = goodDraft({ body: goodDraft().body + "\n\nNestled in a vibrant, bustling village, this hidden gem is a testament to faith." });
    expect(status(d, "style")).toBe("warn");
  });

  it("only counts the site's own pages as internal links", () => {
    expect(status(goodDraft({ internalLinks: ["https://example.com", "/temples"] }), "links")).toBe("warn");
    expect(status(goodDraft({ internalLinks: ["/temples/sri-vaithamanidhi", "/festivals?month=1"] }), "links")).toBe("pass");
  });
});

describe("text helpers", () => {
  it("splits words in English and Tamil", () => {
    expect(words("Hello, **world**! கோயில் நேரம்")).toEqual(["hello", "world", "கோயில்", "நேரம்"]);
  });
  it("reads headings outside code fences", () => {
    expect(headings("## A\n```\n## not\n```\n### B")).toEqual([
      { level: 2, text: "A" },
      { level: 3, text: "B" },
    ]);
  });
  it("measures similarity", () => {
    const a = shingles("one two three four five six seven");
    expect(similarity(a, a)).toBe(1);
    expect(similarity(a, shingles("eight nine ten eleven twelve"))).toBe(0);
  });
});

describe("studio helpers", () => {
  const body = "Lead paragraph.\n\n## First\n\nAlpha.\n\n### Sub\n\nBeta.\n\n## Second\n\nGamma.";

  it("splits a body into H2 sections, keeping H3 inside", () => {
    const s = splitSections(body);
    expect(s.lead).toBe("Lead paragraph.");
    expect(s.sections.map((x) => x.heading)).toEqual(["First", "Second"]);
    expect(s.sections[0].markdown).toContain("### Sub");
  });

  it("replaces one section and leaves the rest", () => {
    const out = replaceSection(body, 1, "## Second, revised\n\nDelta.");
    expect(out).toContain("## First\n\nAlpha.");
    expect(out).toContain("## Second, revised\n\nDelta.");
    expect(out).not.toContain("Gamma");
    // Text without its own heading keeps the old one.
    expect(replaceSection(body, 0, "Only text.")).toContain("## First\n\nOnly text.");
    expect(replaceSection(body, 9, "x")).toBe(body);
  });

  it("makes URL slugs", () => {
    expect(slugify("  Sri Vaithamanidhi Perumal — Temple Timings! ")).toBe("sri-vaithamanidhi-perumal-temple-timings");
    expect(slugify("Café São")).toBe("cafe-sao");
  });

  it("validates a brief with defaults", () => {
    const b = briefSchema.parse({ category: "temple-guides", primaryKeyword: "nava tirupati", articleType: "temple-guide" });
    expect(b).toMatchObject({ language: "en", grounding: true, secondaryKeywords: [], notes: "" });
    expect(() => briefSchema.parse({ category: "x", primaryKeyword: "a", articleType: "temple-guide" })).toThrow();
    expect(() => briefSchema.parse({ category: "x", primaryKeyword: "abc", articleType: "made-up" })).toThrow();
  });
});

describe("database URL on Vercel", async () => {
  const { serverlessDatabaseUrl } = await import("@/server/db");
  const session = "postgresql://postgres.abc:pw@aws-0-eu-central-1.pooler.supabase.com:5432/postgres";
  it("switches the Supabase session pooler to the transaction pooler", () => {
    expect(serverlessDatabaseUrl(session, true)).toBe(session.replace(":5432/", ":6543/"));
  });
  it("leaves other URLs and local runs alone", () => {
    expect(serverlessDatabaseUrl(session, false)).toBe(session);
    expect(serverlessDatabaseUrl("postgresql://u:p@db.abc.supabase.co:5432/postgres", true)).toContain(":5432/");
  });
});
