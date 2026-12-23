import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Search, X } from "lucide-react";
import { collections, sectionFor } from "@/lib/collections";
import { isLocale, localePath, pick, t, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/dates";
import { siteContext } from "@/server/site";
import { countPublishedArticles, listArticleCategories, listPopularArticles, listPublishedArticles } from "@/server/services/content";
import { alternates, breadcrumbJsonLd, JsonLd } from "@/server/seo";
import { Container, Ornament, PageHero, PageSheet } from "@/components/site/Section";
import { ArticleCard } from "@/components/site/ArticleCard";
import { Reveal } from "@/components/site/Reveal";

export const dynamic = "force-dynamic";

const PAGE = 12;

export async function generateMetadata({ params, searchParams }: PageProps<"/[lang]/journal">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const sp = await searchParams;
  const { dict } = await siteContext(lang);
  const filtered = Boolean(sp.q || sp.page);
  return {
    title: dict.journal.eyebrow,
    description: dict.journal.title,
    alternates: alternates(lang, "/journal"),
    // Search results and deeper pages are for visitors; the listing itself is what search engines index.
    robots: filtered ? { index: false, follow: true } : undefined,
  };
}

export default async function JournalPage({ params, searchParams }: PageProps<"/[lang]/journal">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const locale: Locale = lang;
  const sp = await searchParams;
  const { dict } = await siteContext(locale);
  const B = dict.blog;
  const cats = await listArticleCategories();
  const category = typeof sp.category === "string" && cats.some((c) => c.slug === sp.category) ? sp.category : undefined;
  const query = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const page = Math.min(20, Math.max(1, Number.parseInt(typeof sp.page === "string" ? sp.page : "1", 10) || 1));
  const browsing = !query && !category;

  const [articles, total, popular] = await Promise.all([
    listPublishedArticles({ category, q: query || undefined, limit: PAGE * page }),
    countPublishedArticles({ category, q: query || undefined }),
    browsing ? listPopularArticles(4) : Promise.resolve([]),
  ]);
  const [lead, ...rest] = browsing ? articles : [undefined, ...articles];
  const href = (next: { category?: string; q?: string; page?: number }) => {
    const u = new URLSearchParams();
    if (next.category) u.set("category", next.category);
    if (next.q) u.set("q", next.q);
    if (next.page && next.page > 1) u.set("page", String(next.page));
    const s = u.toString();
    return localePath(locale, "/journal") + (s ? `?${s}` : "");
  };
  const catName = (c: { name_en: string; name_ta: string }) => (locale === "ta" && c.name_ta ? c.name_ta : c.name_en);

  return (
    <>
      <JsonLd data={breadcrumbJsonLd(locale, [{ name: dict.common.home, path: "/" }, { name: dict.journal.eyebrow, path: "/journal" }])} />
      <PageHero eyebrow={dict.journal.eyebrow} title={dict.journal.title} intro={dict.heritage.destinationsIntro}>
        <form role="search" action={localePath(locale, "/journal")} className="flex max-w-xl items-stretch border border-mist bg-white focus-within:border-forest">
          {category && <input type="hidden" name="category" value={category} />}
          <label className="sr-only" htmlFor="journal-q">
            {B.search}
          </label>
          <Search size={18} className="ml-4 shrink-0 self-center text-stone" aria-hidden />
          <input id="journal-q" name="q" type="search" defaultValue={query} placeholder={B.searchPlaceholder} maxLength={80} className="min-w-0 flex-1 bg-transparent px-3 py-3 outline-none" />
          <button type="submit" className="btn btn-gold !min-h-0 shrink-0 !px-5">
            {B.searchSubmit}
          </button>
        </form>
      </PageHero>

      <PageSheet>
        <Container className="py-14 md:py-16">
          {/* Categories */}
          <nav aria-label={B.categories} className="flex flex-wrap gap-2">
            {[{ slug: "", name_en: dict.journal.all, name_ta: dict.journal.all }, ...cats].map((c) => {
              const on = (c.slug || undefined) === category;
              return (
                <Link
                  key={c.slug || "all"}
                  href={href({ category: c.slug || undefined, q: query || undefined })}
                  aria-current={on ? "true" : undefined}
                  className={cn("border px-4 py-2 text-[0.72rem] font-bold tracking-[0.14em] uppercase transition-colors [:lang(ta)_&]:tracking-normal [:lang(ta)_&]:normal-case", on ? "border-forest bg-forest text-white" : "border-mist text-charcoal hover:border-forest")}
                >
                  {catName(c)}
                </Link>
              );
            })}
          </nav>

          {query && (
            <p className="mt-8 flex flex-wrap items-center gap-4 text-stone" role="status">
              {t(B.resultsFor, { n: total, q: query })}
              <Link href={href({ category })} className="inline-flex items-center gap-1 text-sm font-bold text-forest">
                <X size={14} aria-hidden /> {B.clear}
              </Link>
            </p>
          )}

          <h2 className="sr-only">{locale === "ta" ? "கட்டுரைகள்" : "Articles"}</h2>
          {articles.length === 0 ? (
            <p className="mt-12 max-w-2xl border-l border-gold pl-6 text-stone">{query ? B.noResults : dict.journal.none}</p>
          ) : (
            <>
              {/* Featured article and popular guides */}
              {browsing && lead && (
                <div className="mt-12 grid gap-10 lg:grid-cols-12">
                  <Reveal variant="mask" className="lg:col-span-8">
                    <p className="eyebrow mb-4">{B.featured}</p>
                    <ArticleCard a={lead} locale={locale} dict={dict} large surface="paper" />
                  </Reveal>
                  {popular.length > 0 && (
                    <aside className="lg:col-span-4">
                      <Reveal variant="fade">
                        <p className="eyebrow mb-4">{B.popular}</p>
                      </Reveal>
                      <ol className="border-t border-mist">
                        {popular.map((a, i) => (
                          <Reveal as="li" key={a.id} delay={i * 0.06} className="border-b border-mist">
                            <Link href={localePath(locale, `/${sectionFor(a.category_slug)}/${a.slug}`)} className="group flex gap-4 py-5">
                              <span className="font-caps text-sm text-gold-deep tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                              <span>
                                <span className="block font-display text-[1.3rem] leading-snug font-semibold text-forest group-hover:text-gold-deep">{pick(a, "title", locale)}</span>
                                <span className="mt-1 block text-xs font-bold text-stone">
                                  {formatDate(new Date(a.published_at).toISOString().slice(0, 10), locale)} · {t(dict.journal.minutes, { n: a.reading_minutes })}
                                </span>
                              </span>
                            </Link>
                          </Reveal>
                        ))}
                      </ol>
                    </aside>
                  )}
                </div>
              )}

              {rest.length > 0 && (
                <section className="mt-16">
                  {browsing && (
                    <div className="mb-8 flex items-center gap-6">
                      <h2 className="type-card">{B.latest}</h2>
                      <span className="h-px flex-1 bg-mist" aria-hidden="true" />
                    </div>
                  )}
                  <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
                    {rest.filter(Boolean).map((a, i) => (
                      <Reveal key={a!.id} delay={(i % 3) * 0.08} className="h-full">
                        <ArticleCard a={a!} locale={locale} dict={dict} surface="paper" />
                      </Reveal>
                    ))}
                  </div>
                </section>
              )}

              {articles.length < total && (
                <div className="mt-14 flex flex-col items-center gap-3">
                  <p className="text-sm text-stone">{t(B.results, { n: total })}</p>
                  <Link href={href({ category, q: query || undefined, page: page + 1 })} scroll={false} className="btn btn-ghost">
                    {B.loadMore}
                  </Link>
                </div>
              )}
            </>
          )}
        </Container>

        {/* Related guide collections */}
        <section className="surface-ash border-t border-mist py-16 md:py-20">
          <Container>
            <Ornament />
            <h2 className="type-section mt-8">{B.moreGuides}</h2>
            <div className="mt-10 grid gap-px overflow-hidden border border-mist bg-mist md:grid-cols-3">
              {(Object.keys(collections) as Array<keyof typeof collections>).map((key) => (
                <Link key={key} href={localePath(locale, `/${key}`)} className="group bg-white p-8 transition-colors hover:bg-ash">
                  <p className="type-card">{collections[key][locale]}</p>
                  <p className="mt-3 text-sm leading-relaxed text-stone">{collections[key].description[locale]}</p>
                  <span className="mt-6 inline-flex items-center gap-2 text-[0.72rem] font-bold tracking-[0.16em] text-forest uppercase group-hover:text-gold-deep">
                    {dict.cinematic.readGuides} <ArrowRight size={14} aria-hidden />
                  </span>
                </Link>
              ))}
            </div>
          </Container>
        </section>
      </PageSheet>
    </>
  );
}
