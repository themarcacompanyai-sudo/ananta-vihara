/**
 * Imports the articles exported from the old WordPress site as unpublished drafts.
 * Nothing is published: each draft carries review notes listing the claims an editor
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

export async function importLegacyArticles(db: Db, articles: LegacyArticle[]): Promise<{ imported: string[]; skipped: string[] }> {
  const imported: string[] = [];
  const skipped: string[] = [];
  for (const a of articles) {
    await db.transaction(async (tx) => {
      const [exists] = await tx.query(`select 1 from articles where slug = $1`, [a.slug]);
      if (exists) {
        skipped.push(a.slug);
        return;
      }
      const [row] = await tx.query<{ id: string }>(
        `insert into articles (slug, category_id, status, title_en, excerpt_en, body_en, seo_title_en, meta_description_en,
                               reading_minutes, temple_id, ai_generated, review_notes)
         values ($1, (select id from article_categories where slug = $2), 'draft', $3, $4, $5, $3, $6, $7,
                 (select id from temples where slug = $8), false, $9)
         returning id`,
        [
          a.slug, a.category, a.title_en, a.excerpt_en, a.body_en, a.excerpt_en.slice(0, 160),
          Math.max(1, Math.round(a.body_en.split(/\s+/).length / 200)), a.temple_slug, reviewNotes(a),
        ],
      );
      await tx.query(
        `insert into article_sources (article_id, url, title, kind, verified) values ($1, $2, $3, 'external', false)`,
        [row.id, a.legacy_url, "Original article on the previous Ananta Vihara website (not an authoritative source)"],
      );
      imported.push(a.slug);
    });
  }
  return { imported, skipped };
}
