import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale, pick } from "@/lib/i18n";
import { siteContext } from "@/server/site";
import { listPublicTemples } from "@/server/services/content";
import { listCircuits } from "@/server/services/planner";
import { distanceLabel } from "@/server/view-models";
import { alternates } from "@/server/seo";
import { Container, PageHero, PageSheet } from "@/components/site/Section";
import { JourneyPlanner } from "@/components/planner/JourneyPlanner";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/journey-planner">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const { dict } = await siteContext(lang);
  return { title: dict.planner.title, description: dict.planner.intro, alternates: alternates(lang, "/journey-planner") };
}

export default async function PlannerPage({ params, searchParams }: PageProps<"/[lang]/journey-planner">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const sp = await searchParams;
  const { dict, settings } = await siteContext(lang);
  const [temples, circuits] = await Promise.all([listPublicTemples(), listCircuits()]);
  const slugs = new Set(temples.map((t) => t.slug));
  const initial = (typeof sp.temples === "string" ? sp.temples.split(",") : []).filter((s) => slugs.has(s)).slice(0, 12);

  return (
    <>
      <PageHero eyebrow={dict.nav.planner} title={dict.planner.title} intro={dict.planner.intro} />
      <PageSheet>
      <Container className="py-16">
        {temples.length === 0 ? (
          <p className="text-stone">{dict.planner.noTemples}</p>
        ) : (
          <JourneyPlanner
            locale={lang}
            dict={dict.planner}
            booking={dict.booking}
            propertyName={settings.property.name}
            initialTemples={initial}
            temples={temples.map((t) => ({ slug: t.slug, name: pick(t, "name", lang), town: t.town, distanceLabel: distanceLabel(t, settings, dict), located: t.latitude !== null && t.longitude !== null }))}
            circuits={circuits.map((c) => ({ slug: c.slug, name: lang === "ta" && c.name_ta ? c.name_ta : c.name_en, temples: c.temples }))}
          />
        )}
      </Container>
      </PageSheet>
    </>
  );
}
