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
import { listPublishedRooms } from "@/server/services/rooms";
import { tripReady, tripSetup, tripTemples } from "@/server/services/trip";
import { placeNames } from "@/server/services/places";
import { integrations } from "@/server/env";
import { PublicTrip } from "./PublicTrip";
import "../../avx.css";
import "../../journey.css";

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
  const [ready, setup, rooms, choice] = settings.features.journey_planner ? await Promise.all([tripReady(), tripSetup(), listPublishedRooms(), tripTemples(lang)]) : [false, null, [], []];
  const ta = lang === "ta";
  const slugs = new Set(temples.map((t) => t.slug));
  const initial = (typeof sp.temples === "string" ? sp.temples.split(",") : []).filter((s) => slugs.has(s)).slice(0, 12);

  return (
    <>
      <PageHero eyebrow={dict.nav.planner} title={dict.planner.title} intro={dict.planner.intro} />
      <PageSheet>
      <Container className="py-16">
        {ready && setup && (
          <PublicTrip
            questions={setup.questions}
            style={setup.style}
            today={setup.today}
            photos={rooms.flatMap((r) => r.images.map((i) => i.url)).slice(0, 5)}
            locale={lang}
            whatsapp={settings.contact.whatsapp}
            extras={{ temples: choice, picked: initial.filter((s) => choice.some((t) => t.slug === s)), places: placeNames(lang), ai: integrations.gemini() }}
            heading={ta ? { title: "உங்கள் பயணத்தைச் சொல்லுங்கள்", text: "நாள் வாரியாக கோயில் பயணத் திட்டம் தயாராகும்" } : { title: "Tell us about your trip", text: "Get a day-by-day temple plan with timings" }}
          />
        )}
        {ready && temples.length > 0 && <h2 className="display-md mb-8 mt-20">{ta ? "அல்லது கோயில்களை நீங்களே தேர்ந்தெடுங்கள்" : "Or choose the temples yourself"}</h2>}
        {temples.length === 0 ? (
          !ready && <p className="text-stone">{dict.planner.noTemples}</p>
        ) : (
          <JourneyPlanner
            locale={lang}
            dict={dict.planner}
            booking={dict.booking}
            propertyName={settings.property.name}
            initialTemples={initial}
            whatsapp={settings.contact.whatsapp}
            temples={temples.map((t) => ({ slug: t.slug, name: pick(t, "name", lang), town: t.town, distanceLabel: distanceLabel(t, settings, dict), located: t.latitude !== null && t.longitude !== null }))}
            circuits={circuits.map((c) => ({ slug: c.slug, name: lang === "ta" && c.name_ta ? c.name_ta : c.name_en, temples: c.temples }))}
          />
        )}
      </Container>
      </PageSheet>
    </>
  );
}
