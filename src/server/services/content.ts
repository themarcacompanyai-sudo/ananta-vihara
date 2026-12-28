import { q, q1 } from "../db";
import { env } from "../env";
import { getSettings } from "./settings";
import { todayIST } from "@/lib/dates";

async function demoAllowed(): Promise<boolean> {
  return env().APP_ENV !== "production" && (await getSettings()).features.show_demo_content === true;
}

// ---- Temples ----------------------------------------------------------------

export interface Temple {
  graha_en: string; graha_ta: string; circuit_order: number | null;
  architecture_en:string; architecture_ta:string; pooja_en:string; pooja_ta:string; verified_at:Date|null;
  id: string;
  slug: string;
  name_en: string;
  name_ta: string;
  deity_en: string;
  deity_ta: string;
  category: "divya_desam" | "nava_tirupati" | "nava_kailayam" | "murugan" | "other";
  circuits: string[];
  town: string;
  district: string;
  latitude: number | null;
  longitude: number | null;
  coordinates_verified: boolean;
  stated_distance_km: number | null;
  stated_distance_source: string | null;
  intro_en: string;
  intro_ta: string;
  history_en: string;
  history_ta: string;
  significance_en: string;
  significance_ta: string;
  travel_info_en: string;
  travel_info_ta: string;
  timings: { label_en: string; label_ta?: string; opens: string; closes: string }[] | null;
  timings_verified: boolean;
  cover_image_url: string | null;
  cover_image_alt: string;
  images: { url: string; alt: string }[];
  status: string;
  verification_status: string;
  is_demo: boolean;
}

export interface SourceRef {
  url: string;
  title: string;
  publisher: string;
  is_official: boolean;
  verified_on: string | null;
}

export async function listPublicTemples(filter: { category?: string; q?: string } = {}): Promise<Temple[]> {
  const demo = await demoAllowed();
  return q<Temple>(
    `select *,case when coordinates_verified then latitude end latitude,case when coordinates_verified then longitude end longitude from temples
      where status = 'published' and verification_status = 'verified' and (not is_demo or $1)
        and ($2::text is null or category = $2 or $2 = any(circuits))
        and ($3::text is null or name_en ilike '%' || $3 || '%' or name_ta ilike '%' || $3 || '%' or town ilike '%' || $3 || '%' or deity_en ilike '%' || $3 || '%')
      order by circuit_order nulls last, stated_distance_km nulls last, name_en`,
    [demo, filter.category ?? null, filter.q?.trim() || null],
  );
}

export async function getPublicTemple(slug: string): Promise<(Temple & { sources: SourceRef[] }) | null> {
  const demo = await demoAllowed();
  return q1(
    `select t.*,case when t.coordinates_verified then t.latitude end latitude,case when t.coordinates_verified then t.longitude end longitude, coalesce((select json_agg(json_build_object('url', s.url, 'title', s.title, 'publisher', s.publisher, 'is_official', s.is_official, 'verified_on', s.verified_on))
                          from temple_sources s where s.temple_id = t.id), '[]'::json) as sources
       from temples t
      where t.slug = $1 and t.status = 'published' and t.verification_status = 'verified' and (not t.is_demo or $2)`,
    [slug, demo],
  );
}

// ---- Festivals ----------------------------------------------------------------

export interface Festival {
 verified_at:Date|null;
  id: string;
  slug: string;
  temple_id: string | null;
  temple_name_en: string | null;
  temple_name_ta: string | null;
  temple_slug: string | null;
  name_en: string;
  name_ta: string;
  category: string;
  starts_on: string;
  ends_on: string;
  summary_en: string;
  summary_ta: string;
  description_en: string;
  description_ta: string;
  significance_en: string;
  significance_ta: string;
  celebration_en: string;
  celebration_ta: string;
  travel_guidance_en: string;
  travel_guidance_ta: string;
  official_announcement_url: string | null;
  cover_image_url: string | null;
  cover_image_alt: string;
  is_demo: boolean;
}

const FESTIVAL_VERIFIED=`f.verification_status = 'verified' and (f.is_demo or (f.verified_at is not null and (f.official_announcement_url like 'https://%' or exists(select 1 from festival_sources fs where fs.festival_id=f.id and fs.is_official and fs.verified_on is not null))))`
const FESTIVAL_SELECT = `
  select f.*, t.name_en as temple_name_en, t.name_ta as temple_name_ta, t.slug as temple_slug
    from festivals f left join temples t on t.id = f.temple_id and t.status='published' and t.verification_status='verified' and (not t.is_demo or f.is_demo)`;

export async function listUpcomingFestivals(limit = 12, from = todayIST()): Promise<Festival[]> {
  const demo = await demoAllowed();
  return q<Festival>(
    `${FESTIVAL_SELECT}
      where f.status = 'published' and ${FESTIVAL_VERIFIED} and (not f.is_demo or $1)
        and f.ends_on >= $2::date
      order by f.starts_on limit $3`,
    [demo, from, limit],
  );
}

export async function listFestivalsBetween(from: string, to: string): Promise<Festival[]> {
  const demo = await demoAllowed();
  return q<Festival>(
    `${FESTIVAL_SELECT}
      where f.status = 'published' and ${FESTIVAL_VERIFIED} and (not f.is_demo or $1)
        and f.starts_on <= $3::date and f.ends_on >= $2::date
      order by f.starts_on`,
    [demo, from, to],
  );
}

export async function festivalsForTemple(templeId: string): Promise<Festival[]> {
  const demo = await demoAllowed();
  return q<Festival>(
    `${FESTIVAL_SELECT}
      where f.temple_id = $1 and f.status = 'published' and ${FESTIVAL_VERIFIED} and (not f.is_demo or $2) and f.ends_on >= $3::date
      order by f.starts_on limit 6`,
    [templeId, demo, todayIST()],
  );
}

export async function getPublicFestival(slug: string): Promise<(Festival & { sources: SourceRef[] }) | null> {
  const demo = await demoAllowed();
  return q1(
    `select x.*, coalesce((select json_agg(json_build_object('url', s.url, 'title', s.title, 'publisher', s.publisher, 'is_official', s.is_official, 'verified_on', s.verified_on))
                          from festival_sources s where s.festival_id = x.id), '[]'::json) as sources
       from (${FESTIVAL_SELECT} where f.slug = $1 and f.status = 'published' and ${FESTIVAL_VERIFIED} and (not f.is_demo or $2)) x`,
    [slug, demo],
  );
}

// ---- Articles ----------------------------------------------------------------

export interface ArticleCard {
 has_ta:boolean;
  id: string;
  slug: string;
  title_en: string;
  title_ta: string;
  excerpt_en: string;
  excerpt_ta: string;
  cover_image_url: string | null;
  cover_alt_en: string;
  cover_alt_ta: string;
  reading_minutes: number;
  published_at: Date;
  category_slug: string | null;
  category_en: string | null;
  category_ta: string | null;
  is_demo: boolean;
}

export interface Article extends ArticleCard {
  body_en: string;
  body_ta: string;
  seo_title_en: string;
  seo_title_ta: string;
  meta_description_en: string;
  meta_description_ta: string;
  keywords: string[];
  temple_id: string | null;
  festival_id: string | null;
  tamil_reviewed: boolean;
  updated_at: Date;
  cover_credit: string;
  cover_credit_url: string | null;
  sources: { url: string | null; title: string; kind: string }[];
  /** Brought over from the earlier website and not checked against a source since: the page says so. */
  from_old_site: boolean;
  /** Reader questions with answers; each may carry a reviewed Tamil version. */
  faqs: Array<{ q_en: string; a_en: string; q_ta?: string; a_ta?: string }>;
  primary_keyword: string;
}

const ARTICLE_CARD = `
  select (a.tamil_reviewed and trim(a.body_ta)<>'') as has_ta,a.id, a.slug, a.title_en, case when a.tamil_reviewed then a.title_ta else '' end as title_ta, a.excerpt_en, case when a.tamil_reviewed then a.excerpt_ta else '' end as excerpt_ta, a.cover_image_url, a.cover_alt_en, case when a.tamil_reviewed then a.cover_alt_ta else '' end as cover_alt_ta,
         a.reading_minutes, a.published_at, a.is_demo, c.slug as category_slug, c.name_en as category_en, c.name_ta as category_ta
    from articles a left join article_categories c on c.id = a.category_id`;

const PUBLIC_ARTICLE = `a.status = 'published' and a.published_at <= now() and (a.is_demo or (a.approved_by is not null and exists(select 1 from article_sources refs where refs.article_id=a.id and (refs.verified or refs.kind='own_site'))))`;

/** Escapes LIKE wildcards in a visitor's search text. */
function likeText(s: string) {
  return s.replace(/[\\%_]/g, (c) => "\\" + c);
}

export async function listPublishedArticles(opts: { limit?: number; offset?: number; category?: string; templeId?: string; festivalId?: string; excludeId?: string; q?: string } = {}): Promise<ArticleCard[]> {
  const demo = await demoAllowed();
  const needle = opts.q?.trim().slice(0, 80) || null;
  return q<ArticleCard>(
    `${ARTICLE_CARD}
      where ${PUBLIC_ARTICLE} and (not a.is_demo or $1)
        and ($2::text is null or c.slug = $2)
        and ($3::uuid is null or a.temple_id = $3)
        and ($4::uuid is null or a.festival_id = $4)
        and ($5::uuid is null or a.id <> $5)
        and ($8::text is null or a.title_en ilike '%' || $8 || '%' or a.excerpt_en ilike '%' || $8 || '%' or a.primary_keyword ilike '%' || $8 || '%'
             or array_to_string(a.keywords, ' ') ilike '%' || $8 || '%' or (a.tamil_reviewed and (a.title_ta ilike '%' || $8 || '%' or a.excerpt_ta ilike '%' || $8 || '%')))
      order by a.published_at desc limit $6 offset $7`,
    [demo, opts.category ?? null, opts.templeId ?? null, opts.festivalId ?? null, opts.excludeId ?? null, opts.limit ?? 24, opts.offset ?? 0, needle ? likeText(needle) : null],
  );
}

/** How many published articles match (for "load more" and result counts). */
export async function countPublishedArticles(opts: { category?: string; q?: string } = {}): Promise<number> {
  const demo = await demoAllowed();
  const needle = opts.q?.trim().slice(0, 80) || null;
  const row = await q1<{ n: number }>(
    `select count(*)::int n from articles a left join article_categories c on c.id = a.category_id
      where ${PUBLIC_ARTICLE} and (not a.is_demo or $1)
        and ($2::text is null or c.slug = $2)
        and ($3::text is null or a.title_en ilike '%' || $3 || '%' or a.excerpt_en ilike '%' || $3 || '%' or a.primary_keyword ilike '%' || $3 || '%'
             or array_to_string(a.keywords, ' ') ilike '%' || $3 || '%' or (a.tamil_reviewed and (a.title_ta ilike '%' || $3 || '%' or a.excerpt_ta ilike '%' || $3 || '%')))`,
    [demo, opts.category ?? null, needle ? likeText(needle) : null],
  );
  return row?.n ?? 0;
}

/** Most-read published articles over the last 90 days (only articles that were actually read). */
export async function listPopularArticles(limit = 4): Promise<ArticleCard[]> {
  const demo = await demoAllowed();
  return q<ArticleCard>(
    `${ARTICLE_CARD}
       join (select article_id, count(*) views from analytics_events
              where event_type = 'article_view' and article_id is not null and created_at >= now() - interval '90 days'
              group by article_id) v on v.article_id = a.id
      where ${PUBLIC_ARTICLE} and (not a.is_demo or $1)
      order by v.views desc, a.published_at desc limit $2`,
    [demo, limit],
  );
}

export async function getPublishedArticle(slug: string): Promise<Article | null> {
  const demo = await demoAllowed();
  return q1<Article>(
    `select a.id,a.slug,a.title_en,a.excerpt_en,a.body_en,a.seo_title_en,a.meta_description_en,a.cover_alt_en,a.cover_image_url,a.cover_credit,a.cover_credit_url,a.keywords,a.temple_id,a.festival_id,a.tamil_reviewed,a.reading_minutes,a.published_at,a.updated_at,a.is_demo,
            case when a.tamil_reviewed then a.title_ta else '' end as title_ta, case when a.tamil_reviewed then a.excerpt_ta else '' end as excerpt_ta, case when a.tamil_reviewed then a.body_ta else '' end as body_ta, case when a.tamil_reviewed then a.seo_title_ta else '' end as seo_title_ta, case when a.tamil_reviewed then a.meta_description_ta else '' end as meta_description_ta, case when a.tamil_reviewed then a.cover_alt_ta else '' end as cover_alt_ta, (a.tamil_reviewed and trim(a.body_ta)<>'') as has_ta,c.slug as category_slug, c.name_en as category_en, c.name_ta as category_ta,
            coalesce((select json_agg(json_build_object('url', s.url, 'title', s.title, 'kind', s.kind)) from article_sources s where s.article_id = a.id and s.verified), '[]'::json) as sources,
            not a.is_demo and not exists (select 1 from article_sources s where s.article_id = a.id and s.verified) as from_old_site,
            a.faqs, a.primary_keyword
       from articles a left join article_categories c on c.id = a.category_id
      where a.slug = $1 and a.status = 'published' and a.published_at <= now() and (a.is_demo or (a.approved_by is not null and exists(select 1 from article_sources refs where refs.article_id=a.id and (refs.verified or refs.kind='own_site')))) and (not a.is_demo or $2)`,
    [slug, demo],
  );
}

export async function listArticleCategories() {
  return q<{ slug: string; name_en: string; name_ta: string }>(`select slug, name_en, name_ta from article_categories order by sort_order`);
}

/** Moves scheduled articles whose time has come to published. Called by cron and lazily. */
export async function publishDueArticles(): Promise<number> {
  const rows = await q(
    `update articles set status = 'published', published_at = scheduled_for
      where status = 'scheduled' and scheduled_for <= now() and approved_by is not null
        and exists (select 1 from article_sources s where s.article_id = articles.id and s.verified)
      returning id`,
  );
  return rows.length;
}

// ---- Reviews -----------------------------------------------------------------

export interface Review {
  id: string;
  guest_name: string;
  rating: number | null;
  title: string;
  body: string;
  source: string;
  source_url: string | null;
  review_date: string | null;
}

export async function listPublishedReviews(limit = 9): Promise<Review[]> {
  const demo = await demoAllowed();
  return q<Review>(
    `select id, guest_name, rating, title, body, source, source_url, review_date from reviews
      where status = 'published' and verified and (not is_demo or $1)
      order by review_date desc nulls last, published_at desc limit $2`,
    [demo, limit],
  );
}

// ---- Gallery -----------------------------------------------------------------

export interface GalleryItem {
  url: string;
  alt: string;
  group: "property" | "rooms" | "temples";
}

export async function galleryItems(): Promise<GalleryItem[]> {
  const rooms = await q<{ url: string; alt_en: string }>(
    `select distinct on (i.url) i.url, i.alt_en from room_images i join rooms r on r.id = i.room_id
      where r.status = 'published' and r.deleted_at is null order by i.url`,
  );
  const media = await q<{ public_url: string; alt_en: string; tags: string[] }>(
    `select public_url, alt_en, tags from media_assets where 'gallery' = any(tags) and public_url is not null order by created_at desc limit 30`,
  );
  const fixed: GalleryItem[] = [
    { url: "/images/property/courtyard-2.jpeg", alt: "Covered courtyard opening onto the backyard", group: "property" },
    { url: "/images/property/kitchen-utensils.jpeg", alt: "Brass and steel utensils in the kitchenette", group: "property" },
  ];
  const seen = new Set<string>();
  return [
    ...media.map((m) => ({ url: m.public_url, alt: m.alt_en, group: (m.tags.includes("temples") ? "temples" : "property") as GalleryItem["group"] })),
    ...rooms.map((r) => ({ url: r.url, alt: r.alt_en, group: "rooms" as const })),
    ...fixed,
  ].filter((i) => (seen.has(i.url) ? false : (seen.add(i.url), true)));
}

// ---- Related records for editorial pages ----------------------------------------

export type TempleSummary = Pick<Temple, "id" | "slug" | "name_en" | "name_ta" | "town" | "deity_en" | "deity_ta" | "intro_en" | "intro_ta" | "cover_image_url" | "cover_image_alt" | "is_demo">;

/** A temple an article is about, under the same visibility rules as the public directory. */
export async function getPublicTempleSummary(id: string): Promise<TempleSummary | null> {
  const demo = await demoAllowed();
  return q1<TempleSummary>(
    `select id, slug, name_en, name_ta, town, deity_en, deity_ta, intro_en, intro_ta, cover_image_url, cover_image_alt, is_demo
       from temples where id = $1 and status = 'published' and verification_status = 'verified' and (not is_demo or $2)`,
    [id, demo],
  );
}

/** A festival an article is about, only if it is published and verified. */
export async function getPublicFestivalById(id: string): Promise<Festival | null> {
  const demo = await demoAllowed();
  return q1<Festival>(`${FESTIVAL_SELECT} where f.id = $1 and f.status = 'published' and ${FESTIVAL_VERIFIED} and (not f.is_demo or $2)`, [id, demo]);
}
