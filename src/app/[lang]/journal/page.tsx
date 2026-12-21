import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, localePath } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import { siteContext } from "@/server/site";
import { listArticleCategories, listPublishedArticles } from "@/server/services/content";
import { alternates } from "@/server/seo";
import { Container, PageHero, PageSheet } from "@/components/site/Section";
import { ArticleCard } from "@/components/site/ArticleCard";
import { Reveal } from "@/components/site/Reveal";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/journal">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const { dict } = await siteContext(lang);
  return { title: dict.journal.eyebrow, description: dict.journal.title, alternates: alternates(lang, "/journal") };
}

export default async function JournalPage({ params, searchParams }: PageProps<"/[lang]/journal">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const sp = await searchParams;
  const { dict } = await siteContext(lang);
  const cats = await listArticleCategories();
  const category = typeof sp.category === "string" && cats.some((c) => c.slug === sp.category) ? sp.category : undefined;
  const articles = await listPublishedArticles({ category, limit: 48 });
  const [lead, ...rest] = articles;

  return (
    <>
      <PageHero eyebrow={dict.journal.eyebrow} title={dict.journal.title} />
      <PageSheet>
      <Container className="py-16">
        <nav aria-label={dict.journal.all} className="mb-12 flex flex-wrap gap-2">
          {[{ slug: "", name_en: dict.journal.all, name_ta: dict.journal.all }, ...cats].map((c) => (
            <Link
              key={c.slug || "all"}
              href={c.slug ? `${localePath(lang, "/journal")}?category=${c.slug}` : localePath(lang, "/journal")}
              aria-current={(c.slug || undefined) === category ? "true" : undefined}
              className={cn("rounded-[4px] border px-4 py-2 text-xs font-bold tracking-[0.15em] uppercase transition-colors", (c.slug || undefined) === category ? "border-forest bg-forest text-ivory" : "border-mist hover:border-forest")}
            >
              {lang === "ta" && c.name_ta ? c.name_ta : c.name_en}
            </Link>
          ))}
        </nav>
        <h2 className="sr-only">{lang === "ta" ? "கட்டுரைகள்" : "Articles"}</h2>
        {!lead ? (
          <p className="text-stone">{dict.journal.none}</p>
        ) : (
          <>
            <Reveal className="max-w-4xl">
              <ArticleCard a={lead} locale={lang} dict={dict} large surface="paper" />
            </Reveal>
            {rest.length > 0 && (
              <div className="mt-16 grid gap-8 md:grid-cols-2 lg:grid-cols-3">
                {rest.map((a, i) => (
                  <Reveal key={a.id} delay={(i % 3) * 0.08} className="h-full">
                    <ArticleCard a={a} locale={lang} dict={dict} surface="paper" />
                  </Reveal>
                ))}
              </div>
            )}
          </>
        )}
      </Container>
      </PageSheet>
    </>
  );
}
