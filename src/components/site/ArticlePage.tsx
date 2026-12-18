import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { sectionFor, collections } from "@/lib/collections";
import { permanentRedirect, notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { isLocale, localePath, t, type Locale } from "@/lib/i18n";
import { formatDate } from "@/lib/dates";
import { Markdown } from "@/lib/markdown";
import { siteContext } from "@/server/site";
import {
  getPublishedArticle,
  listPublishedArticles,
  type Article,
} from "@/server/services/content";
import {
  absoluteUrl,
  alternates,
  breadcrumbJsonLd,
  JsonLd,
} from "@/server/seo";
import { Container, DemoBadge } from "@/components/site/Section";
import { ArticleCard } from "@/components/site/ArticleCard";
import { TrackView } from "@/components/site/TrackView";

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
  const related = await listPublishedArticles({
    category: a.category_slug ?? undefined,
    excludeId: a.id,
    limit: 3,
  });
  const published = new Date(a.published_at).toISOString().slice(0, 10);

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
          {
            name:
              collections[section as keyof typeof collections]?.[lang] ??
              dict.nav.journal,
            path: "/" + section,
          },
          { name: v.title, path: `/${section}/${slug}` },
        ])}
      />
      <header className="bg-forest-deep pt-36 pb-16 text-ivory md:pt-44">
        <Container className="max-w-4xl">
          <nav aria-label="Breadcrumb" className="text-xs text-ivory/50">
            <Link href={localePath(lang, "/")} className="hover:text-ivory">
              {dict.common.home}
            </Link>{" "}
            /{" "}
            <Link
              href={localePath(lang, "/" + section)}
              className="hover:text-ivory"
            >
              {collections[section as keyof typeof collections]?.[lang] ??
                dict.nav.journal}
            </Link>
          </nav>
          <div className="mt-8 flex flex-wrap items-center gap-3 text-xs tracking-[0.2em] text-gold uppercase">
            {a.category_en && (
              <span>
                {lang === "ta" && a.category_ta ? a.category_ta : a.category_en}
              </span>
            )}
            {a.is_demo && <DemoBadge label={dict.common.demo} />}
          </div>
          <h1 lang={v.lang} className="display-lg mt-4 !text-ivory">
            {v.title}
          </h1>
          {v.excerpt && (
            <p lang={v.lang} className="mt-6 text-lg text-ivory/70">
              {v.excerpt}
            </p>
          )}
          <p className="mt-8 text-sm text-ivory/50">
            {formatDate(published, lang, {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}{" "}
            · {t(dict.journal.minutes, { n: a.reading_minutes })}
          </p>
        </Container>
      </header>
      {a.cover_image_url && (
        <div className="bg-forest-deep">
          <Container className="max-w-5xl">
            <div className="relative aspect-[16/9] translate-y-16 overflow-hidden shadow-soft">
              <Image
                src={a.cover_image_url}
                alt={v.alt}
                fill
                priority
                sizes="(min-width:1024px) 1024px, 100vw"
                className="object-cover photo-grade"
              />
            </div>
          </Container>
        </div>
      )}
      <Container
        className={`max-w-3xl pb-20 ${a.cover_image_url ? "pt-32" : "pt-16"}`}
      >
        {lang === "ta" && !v.ta && (
          <p className="mb-10 border-l-2 border-gold bg-cream px-4 py-3 text-sm">
            {dict.journal.tamilFallback}
          </p>
        )}
        <div lang={v.lang} className="prose-av">
          <Markdown source={v.body} />
        </div>
        {a.sources.length > 0 && (
          <section className="mt-16 border-t border-mist pt-8">
            <h2 className="eyebrow">{dict.journal.references}</h2>
            <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm">
              {a.sources.map((s, i) => (
                <li key={i}>
                  {s.url ? (
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="link-underline inline-flex items-center gap-2 text-forest"
                    >
                      {s.title || s.url} <ExternalLink size={12} />
                    </a>
                  ) : (
                    s.title
                  )}
                </li>
              ))}
            </ol>
          </section>
        )}
        <aside className="mt-16 bg-forest p-8 text-ivory">
          <p className="font-display text-3xl">
            {lang === "ta"
              ? "திருக்கோளூரில் தங்க விரும்புகிறீர்களா?"
              : "Staying overnight in Thirukolur?"}
          </p>
          <Link
            href={localePath(lang, "/accommodation")}
            className="btn btn-gold mt-6"
          >
            {dict.nav.stay}
          </Link>
        </aside>
      </Container>
      {related.length > 0 && (
        <section className="bg-cream/60 py-20">
          <Container>
            <h2 className="display-md">{dict.journal.related}</h2>
            <div className="mt-10 grid gap-10 md:grid-cols-3">
              {related.map((r) => (
                <ArticleCard key={r.id} a={r} locale={lang} dict={dict} />
              ))}
            </div>
          </Container>
        </section>
      )}
    </>
  );
}

type Props = { params: Promise<{ lang: string; slug: string }> };
