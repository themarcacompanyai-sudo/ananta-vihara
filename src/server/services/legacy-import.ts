/**
 * Imports the articles exported from the old WordPress site as unpublished drafts.
 * Nothing is published unless the owner's approval is passed in: each draft carries review notes listing the claims an editor
 * must check against official sources, and the original URL as an unverified source.
 * Safe to re-run: existing slugs are skipped, never overwritten.
 */
import type { Db } from "../db";

export interface LegacyArticle {
  legacy_url: string;
  legacy_slug: string;
  legacy_title: string;
  legacy_published: string;
  slug: string;
  category: string;
  temple_slug: string | null;
  title_en: string;
  excerpt_en: string;
  body_en: string;
  legacy_images: string[];
  claims_to_verify: string[];
  claims_total: number;
  editor_note: string | null;
}

export function reviewNotes(a: LegacyArticle): string {
  const lines = [
    `Imported from the old website: ${a.legacy_url} (first published ${a.legacy_published.slice(0, 10)}).`,
    `Original title: "${a.legacy_title}".`,
    "Status: UNVERIFIED. Check every fact against an official or authoritative source, add those sources, review the Tamil, then submit for review.",
  ];
  if (a.editor_note) lines.push(`Editor note: ${a.editor_note}`);
  if (a.claims_to_verify.length) {
    lines.push(`Claims to verify (${a.claims_total} found${a.claims_total > a.claims_to_verify.length ? `, first ${a.claims_to_verify.length} listed` : ""}):`);
    for (const c of a.claims_to_verify) lines.push(`- ${c}`);
  }
  if (a.legacy_images.length) lines.push(`${a.legacy_images.length} image(s) were on the old page; re-upload the ones the property owns to the Media Library.`);
  return lines.join("\n");
}

/** Not published with the others: the old page showed another page's text under this title. */
export const HELD_BACK = new Set(["koonthankulam-bird-sanctuary"]);

const cells = (line: string) => {
  const m = line.match(/^\s*-\s+(.*·.*)$/);
  if (!m) return null;
  const c = m[1].split("·").map((x) => x.trim()).filter(Boolean);
  if (/^\d+\.$/.test(c[0] ?? "")) c.shift();
  return c.length > 1 ? c : null;
};

/** Undoes what the export did to the old pages: flattened tables, run-together lines and page furniture. The wording stays. */
export function tidyBody(source: string): string {
  const text = source
    .replace(/\r\n/g, "\n")
    .replace(/[\u200b-\u200d\ufeff]/g, "")
    .replace(/\s+(?:Next|Previous) Post\b[\s\S]*$/, "")
    .replace(/^##+ *Temple Open Hours: *(.*)$/gim, (_, rest: string) => {
      const [hours, contact] = rest.split(/\s*📞\s*(?:Temple Contact:)?\s*/i);
      return `## Temple open hours\n\n${hours.trim()}${contact ? `\n\n**Temple contact:** ${contact.trim()}` : ""}`;
    })
    .replace(/([^\n]) +(\*\*[A-Z][^*\n]{2,40}:\*\*)/g, "$1\n\n$2")
    .replace(/^(#+ .*?)[, \t]+$/gm, "$1")
    .replace(/^#+[ \t]*$/gm, "");
  const lines = text.split("\n");
  const out: string[] = [];
  let inTable = false;
  let heading = "";
  for (let i = 0; i < lines.length; i++) {
    const c = cells(lines[i]);
    if (!c) {
      inTable = false;
      const h = lines[i].match(/^#+\s+(.*)$/)?.[1];
      if (h && h === heading) continue;
      if (h) heading = h;
      else if (lines[i].trim()) heading = "";
      out.push(lines[i].trimEnd());
      continue;
    }
    // The first row of a flattened table only names its columns.
    const names = !inTable && Boolean(lines[i + 1] && cells(lines[i + 1])) && !/\d|\*\*/.test(c.join(""));
    inTable = true;
    if (!names) out.push(`- **${c[0].replace(/\*\*/g, "")}:** ${c.slice(1).join(", ")}`);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** The opening sentences of the article itself, for cards and search results. */
export function openingLines(body: string, max = 200): string {
  const first = body.split("\n").find((l) => l.trim().length > 40 && !/^\s*(#|-|>|\d+\.)/.test(l)) ?? "";
  const plain = first.replace(/\*+/g, "").replace(/\s+/g, " ").trim();
  if (plain.length <= max) return plain;
  const cut = plain.slice(0, max);
  const stop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "));
  return stop > 80 ? cut.slice(0, stop + 1) : cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:–—-]+$/, "") + "…";
}

/**
 * With `publishAs` (the approving owner's profile id) the articles go live at once, as the property's own
 * earlier writing and with their original date. Without it they stay drafts.
 */
export async function importLegacyArticles(db: Db, articles: LegacyArticle[], publishAs?: string): Promise<{ imported: string[]; skipped: string[] }> {
  const imported: string[] = [];
  const skipped: string[] = [];
  for (const a of articles) {
    await db.transaction(async (tx) => {
      const [exists] = await tx.query(`select 1 from articles where slug = $1`, [a.slug]);
      if (exists) {
        skipped.push(a.slug);
        return;
      }
      const body = tidyBody(a.body_en);
      const excerpt = openingLines(body);
      const live = publishAs && !HELD_BACK.has(a.slug) ? publishAs : null;
      const [row] = await tx.query<{ id: string }>(
        `insert into articles (slug, category_id, title_en, excerpt_en, body_en, seo_title_en, meta_description_en,
                               reading_minutes, temple_id, ai_generated, review_notes, status, approved_by, approved_at, published_at)
         values ($1, (select id from article_categories where slug = $2), $3, $4, $5, $3, $6, $7,
                 (select id from temples where slug = $8), false, $9, $10, $11::uuid, case when $11::uuid is null then null else now() end, $12)
         returning id`,
        [
          a.slug, a.category, a.title_en, excerpt, body, openingLines(body, 158),
          Math.max(1, Math.round(body.split(/\s+/).length / 200)), a.temple_slug, reviewNotes(a),
          live ? "published" : "draft", live, live ? `${a.legacy_published.slice(0, 19)}+05:30` : null,
        ],
      );
      await tx.query(
        `insert into article_sources (article_id, url, title, kind, verified) values ($1, $2, $3, $4, false)`,
        [row.id, a.legacy_url, "Original article on the previous Ananta Vihara website (not an authoritative source)", live ? "own_site" : "external"],
      );
      imported.push(a.slug);
    });
  }
  return { imported, skipped };
}
