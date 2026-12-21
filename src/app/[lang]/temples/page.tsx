import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n";
import { siteContext } from "@/server/site";
import { listPublicTemples, listUpcomingFestivals } from "@/server/services/content";
import { propertyPoint, templeListItem } from "@/server/view-models";
import { alternates } from "@/server/seo";
import { Container, PageHero, PageSheet } from "@/components/site/Section";
import { TempleDirectory } from "@/components/site/TempleDirectory";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/temples">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const { dict } = await siteContext(lang);
  return { title: dict.temples.title, description: dict.temples.intro, alternates: alternates(lang, "/temples") };
}

export default async function TemplesPage({ params, searchParams }: PageProps<"/[lang]/temples">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const sp = await searchParams;
  const { dict, settings } = await siteContext(lang);
  const [temples, festivals] = await Promise.all([listPublicTemples(), listUpcomingFestivals(500)]);
  const counts = new Map<string, number>();
  festivals.forEach((f) => f.temple_id && counts.set(f.temple_id, (counts.get(f.temple_id) ?? 0) + 1));
  const items = temples.map((t) => templeListItem(t, settings, dict, lang, counts.get(t.id) ?? 0));
  const cats = dict.temples.categories as Record<string, string>;
  const initial = typeof sp.circuit === "string" && sp.circuit in cats ? sp.circuit : "";
  const T = dict.temples;

  return (
    <>
      <PageHero eyebrow={T.eyebrow} title={T.title} intro={T.intro} />
      <PageSheet>
      <Container className="py-16">
        <h2 className="sr-only">{lang === "ta" ? "கோயில் பட்டியல்" : "Temple directory"}</h2>
        {items.length === 0 ? (
          <p className="text-stone">{T.none}</p>
        ) : (
          <TempleDirectory
            items={items}
            property={propertyPoint(settings)}
            categories={cats}
            initialCategory={initial}
            labels={{
              search: T.search,
              category: T.category,
              allCategories: T.allCategories,
              deity: T.deity,
              explore: T.explore,
              directions: T.directions,
              mapUnavailable: T.mapUnavailable,
              demo: dict.common.demo,
              withFestivals: T.withFestivals,
              maxDistance: T.maxDistance,
              any: T.any,
              results: T.results,
              none: T.noMatch,
              upcoming: T.upcoming,
            }}
          />
        )}
      </Container>
      </PageSheet>
    </>
  );
}
