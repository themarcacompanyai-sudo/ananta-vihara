import type { Metadata } from "next";
import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import { sectionFor, collections } from "@/lib/collections";
import { permanentRedirect, notFound } from "next/navigation";
import { CalendarDays, ExternalLink, Landmark, MapPin } from "lucide-react";
import { isLocale, localePath, pick, t, type Locale } from "@/lib/i18n";
import { formatDate } from "@/lib/dates";
import { Markdown, markdownHeadings } from "@/lib/markdown";
import { siteContext } from "@/server/site";
import {
  getPublicFestivalById,
  getPublicTempleSummary,
  getPublishedArticle,
  listPublishedArticles,
  type Article,
} from "@/server/services/content";
import { festivalDates } from "@/server/view-models";
import {
  absoluteUrl,
  alternates,
  breadcrumbJsonLd,
  JsonLd,
} from "@/server/seo";
import { Container, DemoBadge, PageSheet } from "@/components/site/Section";
import { ArticleCard } from "@/components/site/ArticleCard";
import { TrackView } from "@/components/site/TrackView";
import { TableOfContents } from "@/components/site/TableOfContents";
import { PageBackdrop } from "@/components/cinematic/PageBackdrop";

export const dynamic = "force-dynamic";

/** Tamil is shown only once a reviewer has approved it; otherwise English with a notice. */
function view(a: Article, locale: Locale) {
  const ta = locale === "ta" && a.tamil_reviewed && a.body_ta.trim().length > 0;
  return {
    ta,
    lang: ta ? "ta" : "en",
    title: ta ? a.title_ta || a.title_en : a.title_en,
    seoTitle: ta ? a.seo_title_ta || a.title_ta : a.seo_title_en || a.title_en,
    description: ta
      ? a.meta_description_ta || a.excerpt_ta
      : a.meta_description_en || a.excerpt_en,
    excerpt: ta ? a.excerpt_ta : a.excerpt_en,
    body: ta ? a.body_ta : a.body_en,
    alt: ta ? a.cover_alt_ta || a.cover_alt_en : a.cover_alt_en,
  };
}

export async function articleMetadata(
  { params }: Props,
  section: string,
): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) return {};
  const a = await getPublishedArticle(slug);
  if (!a) return {};
  const v = view(a, lang);
  const alt = alternates(lang, `/${section}/${slug}`);
  const hasTa = a.tamil_reviewed && a.body_ta.trim().length > 0;
  return {
    title: v.seoTitle,
    description: v.description,
    keywords: a.keywords,
    // The untranslated Tamil URL duplicates English, so it canonicalises there.
    alternates: hasTa
      ? alt
      : { canonical: absoluteUrl(localePath("en", `/${section}/${slug}`)) },
    openGraph: {
      type: "article",
      title: v.title,
      description: v.description,
      publishedTime: new Date(a.published_at).toISOString(),
      images: a.cover_image_url ? [a.cover_image_url] : [],
    },
    robots: a.is_demo ? { index: false } : undefined,
  };
}

export async function articlePage({ params }: Props, section: string) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const a = await getPublishedArticle(slug);
  if (!a) notFound();
  const actual = sectionFor(a.category_slug);
  if (actual !== section || (lang === "ta" && !a.has_ta))
    permanentRedirect(localePath(a.has_ta ? lang : "en", `/${actual}/${slug}`));
  const { dict } = await siteContext(lang);
  const v = view(a, lang);
  const [related, temple, festival] = await Promise.all([
    listPublishedArticles({
      category: a.category_slug ?? undefined,
      excludeId: a.id,
      limit: 3,
    }),
    a.temple_id ? getPublicTempleSummary(a.temple_id) : null,
    a.festival_id ? getPublicFestivalById(a.festival_id) : null,
  ]);
  const published = new Date(a.published_at).toISOString().slice(0, 10);
  const updated = new Date(a.updated_at).toISOString().slice(0, 10);
  const headings = markdownHeadings(v.body);
  const showToc = headings.length >= 2;
  const C = dict.cinematic;
  const sectionName =
    collections[section as keyof typeof collections]?.[lang] ?? dict.nav.journal;
  const longDate = { day: "numeric", month: "long", year: "numeric" } as const;

  const ld = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: v.title,
    description: v.description,
    inLanguage: v.lang,
    datePublished: new Date(a.published_at).toISOString(),
    dateModified: new Date(a.updated_at).toISOString(),
    mainEntityOfPage: absoluteUrl(localePath(lang, `/${section}/${slug}`)),
    publisher: {
      "@type": "Organization",
      name: "Ananta Vihara",
      logo: {
        "@type": "ImageObject",
        url: absoluteUrl("/images/brand/logo.png"),
      },
    },
    author: { "@type": "Organization", name: "Ananta Vihara" },
    ...(a.cover_image_url ? { image: absoluteUrl(a.cover_image_url) } : {}),
  };

  return (
    <>
      <TrackView event="article_view" id={a.id} />
      {!a.is_demo && <JsonLd data={ld} />}
      <JsonLd
        data={breadcrumbJsonLd(lang, [
          { name: dict.common.home, path: "/" },
          { name: sectionName, path: "/" + section },
          { name: v.title, path: `/${section}/${slug}` },
        ])}
      />
      <PageBackdrop src={a.cover_image_url} id={`article-${a.slug}`} tone="dawn" />

      {/* Cinematic cover: the article's own photograph (or the journal scene) behind a bold editorial title. */}
      <header className="cine-mast">
        <Container className="relative w-full">
          <nav aria-label="Breadcrumb" className="cine-in text-xs font-semibold tracking-wide text-ivory/75" style={{ "--d": "0s" } as CSSProperties}>
            <Link href={localePath(lang, "/")} className="hover:text-ivory">
              {dict.common.home}
            </Link>
            <span aria-hidden="true"> / </span>
            <Link href={localePath(lang, "/" + section)} className="hover:text-ivory">
              {sectionName}
            </Link>
          </nav>
          <div className="eyebrow cine-in mt-8 flex flex-wrap items-center gap-3" style={{ "--d": ".06s" } as CSSProperties}>
            {a.category_en && <span>{lang === "ta" && a.category_ta ? a.category_ta : a.category_en}</span>}
            {a.is_demo && <DemoBadge label={dict.common.demo} />}
          </div>
          <h1 lang={v.lang} className="type-article cine-mast-title cine-in mt-5 max-w-5xl" style={{ "--d": ".12s" } as CSSProperties}>
            {v.title}
          </h1>
          {v.excerpt && (
            <p lang={v.lang} className="cine-mast-intro cine-in mt-6 max-w-3xl" style={{ "--d": ".2s" } as CSSProperties}>
              {v.excerpt}
            </p>
          )}
          <p className="cine-in mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-semibold text-ivory/85" style={{ "--d": ".28s" } as CSSProperties}>
            <time dateTime={published}>{formatDate(published, lang, longDate)}</time>
            <span aria-hidden="true" className="h-1 w-1 rounded-full bg-gold-bright" />
            <span>{t(dict.journal.minutes, { n: a.reading_minutes })}</span>
            {updated > published && (
              <>
                <span aria-hidden="true" className="h-1 w-1 rounded-full bg-gold-bright" />
                <span>
                  {lang === "ta" ? "புதுப்பிக்கப்பட்டது" : "Updated"} <time dateTime={updated}>{formatDate(updated, lang, longDate)}</time>
                </span>
              </>
            )}
          </p>
        </Container>
      </header>

      <PageSheet>
        <Container className="py-14 md:py-20">
          <div className={showToc ? "grid gap-12 lg:grid-cols-[13.5rem_minmax(0,1fr)] xl:grid-cols-[13.5rem_minmax(0,1fr)_17rem]" : "grid gap-12 xl:grid-cols-[minmax(0,1fr)_17rem]"}>
            {showToc && (
              <aside className="hidden lg:block">
                <TableOfContents headings={headings} label={C.onThisPage} className="sticky top-28" />
              </aside>
            )}

            <article className="min-w-0">
              {lang === "ta" && !v.ta && (
                <p className="mb-10 max-w-[68ch] rounded-md border-l-2 border-gold bg-cream px-4 py-3 text-sm">
                  {dict.journal.tamilFallback}
                </p>
              )}
              {showToc && (
                <details className="mb-10 max-w-[68ch] rounded-lg border border-mist bg-white px-5 py-4 lg:hidden">
                  <summary className="eyebrow">{C.onThisPage}</summary>
                  <ol className="mt-3 space-y-2 text-sm">
                    {headings.map((h) => (
                      <li key={h.id} className={h.level === 3 ? "pl-4" : "font-semibold"}>
                        <a href={`#${h.id}`} className="text-forest hover:underline">
                          {h.text}
                        </a>
                      </li>
                    ))}
                  </ol>
                </details>
              )}
              {a.cover_image_url && (
                <figure className="mb-12 max-w-[68ch]">
                  <div className="relative aspect-[16/10] overflow-hidden rounded-lg shadow-soft">
                    <Image src={a.cover_image_url} alt={v.alt} fill sizes="(min-width:1024px) 720px, 100vw" className="object-cover photo-grade" />
                  </div>
                  {v.alt && <figcaption className="mt-3 text-xs text-stone">{v.alt}</figcaption>}
                </figure>
              )}
              <div lang={v.lang} className="prose-av">
                <Markdown source={v.body} />
              </div>
              {a.sources.length > 0 && (
                <section className="mt-16 max-w-[68ch] border-t border-mist pt-8">
                  <h2 className="eyebrow">{dict.journal.references}</h2>
                  <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm">
                    {a.sources.map((s, i) => (
                      <li key={i}>
                        {s.url ? (
                          <a href={s.url} target="_blank" rel="noopener noreferrer" className="link-underline inline-flex items-center gap-2 text-forest">
                            {s.title || s.url} <ExternalLink size={12} aria-hidden />
                          </a>
                        ) : (
                          s.title
                        )}
                      </li>
                    ))}
                  </ol>
                </section>
              )}
            </article>

            <aside className={showToc ? "space-y-6 lg:col-start-2 xl:col-start-auto" : "space-y-6"}>
              {temple && (
                <section className="rounded-lg bg-white p-6 shadow-soft">
                  <p className="eyebrow">{C.articleTemple}</p>
                  <h2 className="type-card mt-3">
                    <Link href={localePath(lang, `/temples/${temple.slug}`)} className="hover:text-emerald">
                      {pick(temple, "name", lang)}
                    </Link>
                  </h2>
                  {lang === "en" && temple.name_ta && (
                    <p lang="ta" className="mt-1 font-display text-lg text-stone">
                      {temple.name_ta}
                    </p>
                  )}
                  <p className="mt-3 flex items-center gap-2 text-sm text-stone">
                    <MapPin size={14} className="text-gold-deep" aria-hidden />
                    {temple.town}
                  </p>
                  {temple.is_demo && <p className="mt-3"><DemoBadge label={dict.common.demo} /></p>}
                  <Link href={localePath(lang, `/temples/${temple.slug}`)} className="btn btn-forest mt-5 w-full !min-h-11">
                    <Landmark size={15} aria-hidden /> {C.visitTemple}
                  </Link>
                </section>
              )}
              {festival && (
                <section className="rounded-lg bg-white p-6 shadow-soft">
                  <p className="eyebrow">{C.articleFestival}</p>
                  <h2 className="type-card mt-3">
                    <Link href={localePath(lang, `/festivals/${festival.slug}`)} className="hover:text-emerald">
                      {pick(festival, "name", lang)}
                    </Link>
                  </h2>
                  <p className="mt-3 flex items-center gap-2 text-sm text-stone">
                    <CalendarDays size={14} className="text-gold-deep" aria-hidden />
                    {festivalDates(festival, lang, dict).date}
                  </p>
                  {festival.is_demo && <p className="mt-3"><DemoBadge label={dict.common.demo} /></p>}
                  <Link href={localePath(lang, `/festivals/${festival.slug}`)} className="btn btn-ghost mt-5 w-full !min-h-11">
                    {C.festivalDetails}
                  </Link>
                </section>
              )}
              <section className="scene overflow-hidden rounded-lg bg-forest p-7 text-ivory">
                <p className="eyebrow">{C.stayNearby}</p>
                <p className="mt-3 font-display text-[1.75rem] leading-tight text-ivory">
                  {lang === "ta" ? "திருக்கோளூரில் தங்க விரும்புகிறீர்களா?" : "Staying overnight in Thirukolur?"}
                </p>
                <Link href={localePath(lang, "/accommodation")} className="btn btn-gold mt-6 w-full">
                  {dict.nav.stay}
                </Link>
              </section>
            </aside>
          </div>
        </Container>

        {related.length > 0 && (
          <section className="bg-cream/60 py-20">
            <Container>
              <h2 className="type-section">{dict.journal.related}</h2>
              <div className="mt-10 grid gap-8 md:grid-cols-3">
                {related.map((r) => (
                  <ArticleCard key={r.id} a={r} locale={lang} dict={dict} surface="paper" />
                ))}
              </div>
            </Container>
          </section>
        )}
      </PageSheet>
    </>
  );
}

type Props = { params: Promise<{ lang: string; slug: string }> };
