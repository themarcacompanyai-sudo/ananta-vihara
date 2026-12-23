/**
 * Quality control for AI-drafted (and human) journal articles. Pure and
 * deterministic, so it runs in the editor as the draft changes and again on
 * the server before a draft is saved.
 *
 * "fail" blocks saving; "warn" is shown to the editor; "pass" is fine.
 */

export type CheckStatus = "pass" | "warn" | "fail";
export interface QualityCheck {
  id: string;
  label: string;
  status: CheckStatus;
  detail: string;
}
export interface QualityReport {
  score: number;
  blocking: boolean;
  checks: QualityCheck[];
}

export interface DraftForCheck {
  title: string;
  seoTitle: string;
  metaDescription: string;
  slug: string;
  excerpt: string;
  body: string;
  primaryKeyword: string;
  secondaryKeywords: string[];
  articleType: string;
  faqs: Array<{ q: string; a: string }>;
  internalLinks: string[];
  sources: Array<{ url: string; title?: string }>;
}

/** Article types whose claims are about temples, rituals or timings: they need stronger sourcing. */
export const FACTUAL_TYPES = new Set(["temple-guide", "festival-guide", "pilgrimage-itinerary"]);

/** Phrases that mark machine-sounding travel copy. */
export const AI_CLICHES = [
  "nestled",
  "delve",
  "tapestry",
  "embark on a journey",
  "embark on a spiritual journey",
  "in conclusion",
  "whether you're",
  "whether you are a",
  "hidden gem",
  "a testament to",
  "vibrant",
  "bustling",
  "breathtaking",
  "unforgettable",
  "it is worth noting",
  "it's worth noting",
  "in today's",
  "look no further",
  "a must-visit",
  "steeped in",
  "plethora",
  "myriad",
  "unlock",
  "elevate your",
  "serene ambiance",
  "rich cultural heritage",
  "spiritual seekers",
];

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const INTERNAL_PATHS = ["/temples", "/festivals", "/journey-planner", "/pilgrimage-guides", "/travel-guides", "/destinations", "/journal", "/accommodation", "/book", "/contact"];

export function words(text: string): string[] {
  return (
    text
      .toLowerCase()
      .replace(/[`*_#>\[\]()!]/g, " ")
      .match(/[\p{L}\p{M}\p{N}']+/gu) ?? []
  );
}

/** Markdown headings with their level, in order. */
export function headings(body: string): Array<{ level: number; text: string }> {
  const out: Array<{ level: number; text: string }> = [];
  let fenced = false;
  for (const line of body.split(/\r?\n/)) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    if (fenced) continue;
    const m = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (m) out.push({ level: m[1].length, text: m[2] });
  }
  return out;
}

function sentences(text: string): string[] {
  return text
    .replace(/^#{1,6}\s+.*$/gm, "")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 20);
}

/** Word 5-gram shingles, for near-duplicate detection. */
export function shingles(text: string, n = 5): Set<string> {
  const w = words(text);
  const out = new Set<string>();
  for (let i = 0; i + n <= w.length; i++) out.add(w.slice(i, i + n).join(" "));
  return out;
}

export function similarity(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  const [small, big] = a.size < b.size ? [a, b] : [b, a];
  for (const s of small) if (big.has(s)) inter++;
  return inter / (a.size + b.size - inter);
}

function countPhrase(haystack: string, needle: string): number {
  if (!needle.trim()) return 0;
  const h = haystack.toLowerCase();
  const n = needle.toLowerCase().trim();
  let i = 0;
  let c = 0;
  while ((i = h.indexOf(n, i)) !== -1) {
    c++;
    i += n.length;
  }
  return c;
}

/**
 * Runs every check. `existing` are other articles (title and body) for the
 * duplicate check; `takenSlugs` are URLs already in use.
 */
export function checkDraft(
  d: DraftForCheck,
  ctx: { existing?: Array<{ slug: string; title: string; body: string }>; takenSlugs?: string[] } = {},
): QualityReport {
  const checks: QualityCheck[] = [];
  const add = (id: string, label: string, status: CheckStatus, detail: string) => checks.push({ id, label, status, detail });
  const body = d.body ?? "";
  const bodyWords = words(body);
  const wc = bodyWords.length;
  const hs = headings(body);
  const h2 = hs.filter((h) => h.level === 2);
  const kw = d.primaryKeyword.trim().toLowerCase();
  const factual = FACTUAL_TYPES.has(d.articleType);

  // ---- Metadata
  if (!d.title.trim()) add("title", "Title", "fail", "Add a title.");
  else add("title", "Title", "pass", `${d.title.trim().length} characters.`);
  const st = d.seoTitle.trim().length;
  add("seo-title", "SEO title", !st ? "fail" : st > 65 ? "warn" : "pass", !st ? "Add an SEO title." : st > 65 ? `${st} characters: search results cut titles after about 60.` : `${st} characters.`);
  const md = d.metaDescription.trim().length;
  add(
    "meta",
    "Meta description",
    !md ? "fail" : md < 110 || md > 165 ? "warn" : "pass",
    !md ? "Add a meta description." : `${md} characters${md < 110 ? ": a little short (aim for 120–160)." : md > 165 ? ": likely to be cut (aim for 120–160)." : "."}`,
  );
  if (!SLUG.test(d.slug)) add("slug", "URL slug", "fail", "Use lower-case words joined by hyphens.");
  else if (ctx.takenSlugs?.includes(d.slug)) add("slug", "URL slug", "fail", `/${d.slug} is already used by another article.`);
  else if (d.slug.length > 80) add("slug", "URL slug", "warn", "Shorter URLs are easier to share.");
  else add("slug", "URL slug", "pass", `/${d.slug}`);

  // ---- Keyword relevance (and no stuffing)
  if (!kw) add("keyword", "Primary keyword", "warn", "No primary keyword set.");
  else {
    const where = [
      ["title", countPhrase(d.title, kw) + countPhrase(d.seoTitle, kw) > 0],
      ["meta description", countPhrase(d.metaDescription, kw) > 0],
      ["introduction", countPhrase(body.slice(0, 900) + " " + d.excerpt, kw) > 0],
      ["a section heading", h2.some((h) => countPhrase(h.text, kw) > 0)],
    ] as const;
    const missing = where.filter(([, ok]) => !ok).map(([w]) => w);
    const uses = countPhrase(body, kw);
    const density = wc ? (uses * Math.max(1, words(kw).length)) / wc : 0;
    if (density > 0.025) add("keyword", "Primary keyword", "warn", `Used ${uses} times (${(density * 100).toFixed(1)}% of words): reads as keyword stuffing. Use it naturally.`);
    else if (missing.length > 2) add("keyword", "Primary keyword", "warn", `Not found in the ${missing.join(", ")}.`);
    else add("keyword", "Primary keyword", "pass", missing.length ? `Present; consider adding it to the ${missing.join(" and ")}.` : `Present in title, description, introduction and headings (${uses}× in the body).`);
  }
  const secondary = d.secondaryKeywords.map((k) => k.trim()).filter(Boolean);
  if (secondary.length) {
    const used = secondary.filter((k) => countPhrase(body, k) > 0);
    add("secondary", "Secondary keywords", used.length >= Math.ceil(secondary.length / 2) ? "pass" : "warn", `${used.length} of ${secondary.length} used${used.length < secondary.length ? `; missing: ${secondary.filter((k) => !used.includes(k)).join(", ")}` : ""}.`);
  }

  // ---- Completeness
  const minWords = factual ? 700 : 550;
  add("length", "Article length", !wc ? "fail" : wc < minWords * 0.6 ? "fail" : wc < minWords ? "warn" : "pass", `${wc} words${wc < minWords ? ` (a complete ${factual ? "guide" : "article"} usually needs ${minWords}+).` : "."}`);
  add("intro", "Introduction", d.excerpt.trim().length >= 60 ? "pass" : "warn", d.excerpt.trim().length >= 60 ? "Excerpt present." : "Write a one- or two-sentence introduction (excerpt).");
  add("faqs", "FAQs", d.faqs.length >= 3 ? "pass" : "warn", `${d.faqs.length} question${d.faqs.length === 1 ? "" : "s"}${d.faqs.length < 3 ? " (3–6 helps readers and search)." : "."}`);
  const emptyFaq = d.faqs.filter((f) => !f.q.trim() || !f.a.trim()).length;
  if (emptyFaq) add("faq-empty", "FAQ answers", "fail", `${emptyFaq} FAQ${emptyFaq === 1 ? " is" : "s are"} missing a question or an answer.`);

  // ---- Heading hierarchy
  const problems: string[] = [];
  if (hs.some((h) => h.level === 1)) problems.push("the body has an H1 (the page title is the only H1)");
  if (hs[0] && hs[0].level > 2) problems.push("the first heading is below H2");
  hs.forEach((h, i) => {
    if (i && h.level > hs[i - 1].level + 1) problems.push(`"${h.text}" skips a level`);
  });
  if (hs.some((h) => h.level > 3)) problems.push("headings deeper than H3");
  add(
    "headings",
    "Heading structure",
    problems.length ? "fail" : h2.length < 3 ? "warn" : "pass",
    problems.length ? `Fix: ${problems.slice(0, 3).join("; ")}.` : h2.length < 3 ? `${h2.length} H2 section${h2.length === 1 ? "" : "s"}: aim for at least 3.` : `${h2.length} H2 sections, ${hs.length - h2.length} H3.`,
  );

  // ---- Factual references
  const urls = d.sources.filter((s) => /^https:\/\//.test(s.url));
  const need = factual ? 2 : 1;
  add(
    "sources",
    "Source references",
    urls.length >= need ? "pass" : factual ? "fail" : "warn",
    urls.length >= need ? `${urls.length} HTTPS source${urls.length === 1 ? "" : "s"}; an editor must verify each before approval.` : `${urls.length} source${urls.length === 1 ? "" : "s"}: ${factual ? "temple and festival content needs at least 2 reliable sources" : "add at least one reliable source"}.`,
  );
  const specifics = (body.match(/\b\d{1,2}[:.]\d{2}\s*(?:am|pm|a\.m\.|p\.m\.)?|\b\d{1,2}\s*(?:am|pm)\b|\b(?:1[0-9]|20)\d{2}\b|\b\d+(?:\.\d+)?\s*(?:km|kilomet)/gi) ?? []).length;
  if (specifics) add("specifics", "Times, dates and distances", urls.length ? "warn" : "fail", `${specifics} specific time, year or distance${specifics === 1 ? "" : "s"}: check each against the sources before approval.`);

  // ---- Internal linking
  const valid = d.internalLinks.filter((p) => INTERNAL_PATHS.some((base) => p === base || p.startsWith(base + "/") || p.startsWith(base + "?")));
  add("links", "Internal links", valid.length >= 2 ? "pass" : "warn", valid.length >= 2 ? `${valid.length} suggested: ${valid.slice(0, 4).join(", ")}.` : "Suggest at least two related pages on the site.");

  // ---- Duplicate content
  let worst = { slug: "", title: "", score: 0 };
  if (ctx.existing?.length && wc > 80) {
    const mine = shingles(body);
    for (const e of ctx.existing) {
      const s = similarity(mine, shingles(e.body));
      const titleSame = e.title.trim().toLowerCase() === d.title.trim().toLowerCase();
      const score = titleSame ? Math.max(s, 0.6) : s;
      if (score > worst.score) worst = { slug: e.slug, title: e.title, score };
    }
  }
  add(
    "duplicate",
    "Duplicate content",
    worst.score >= 0.5 ? "fail" : worst.score >= 0.2 ? "warn" : "pass",
    worst.score >= 0.2 ? `Overlaps ${Math.round(worst.score * 100)}% with “${worst.title}” (/${worst.slug}).` : "No close match with existing articles.",
  );

  // ---- Machine-sounding writing
  const lower = body.toLowerCase();
  const cliches = AI_CLICHES.filter((c) => lower.includes(c));
  const starts = new Map<string, number>();
  for (const s of sentences(body)) {
    const k = words(s).slice(0, 2).join(" ");
    if (k) starts.set(k, (starts.get(k) ?? 0) + 1);
  }
  const repeatedStarts = [...starts.entries()].filter(([, n]) => n >= 4).map(([k]) => `“${k}…”`);
  const tri = new Map<string, number>();
  for (let i = 0; i + 3 <= bodyWords.length; i++) {
    const k = bodyWords.slice(i, i + 3).join(" ");
    tri.set(k, (tri.get(k) ?? 0) + 1);
  }
  const stop = /^(of the|in the|to the|on the|and the|at the|from the|the temple|is one|one of|it is)/;
  const repeatedPhrases = [...tri.entries()].filter(([k, n]) => n >= 5 && !stop.test(k) && (!kw || !k.includes(kw.split(" ")[0]))).map(([k]) => `“${k}”`);
  const issues = [
    cliches.length ? `stock phrases: ${cliches.slice(0, 6).join(", ")}` : "",
    repeatedStarts.length ? `sentences repeatedly start with ${repeatedStarts.slice(0, 3).join(", ")}` : "",
    repeatedPhrases.length ? `repeated phrases ${repeatedPhrases.slice(0, 3).join(", ")}` : "",
  ].filter(Boolean);
  add("style", "Natural writing", issues.length >= 2 || cliches.length >= 4 ? "warn" : issues.length ? "warn" : "pass", issues.length ? `Rewrite: ${issues.join("; ")}.` : "No stock AI phrasing or repetitive patterns found.");

  const weights: Record<CheckStatus, number> = { pass: 1, warn: 0.5, fail: 0 };
  const score = Math.round((checks.reduce((s, c) => s + weights[c.status], 0) / checks.length) * 100);
  return { score, blocking: checks.some((c) => c.status === "fail"), checks };
}
