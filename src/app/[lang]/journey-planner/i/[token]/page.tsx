import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { isLocale, localePath } from "@/lib/i18n";
import { formatDate } from "@/lib/dates";
import { siteContext } from "@/server/site";
import { getSavedPlan } from "@/server/services/planner";
import { Container } from "@/components/site/Section";
import { ItineraryView } from "@/components/planner/ItineraryView";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function SavedItineraryPage({ params }: PageProps<"/[lang]/journey-planner/i/[token]">) {
  const { lang, token } = await params;
  if (!isLocale(lang)) notFound();
  const saved = await getSavedPlan(token);
  if (!saved) notFound();
  const { dict } = await siteContext(lang);
  const { plan } = saved;
  return (
    <>
      <section className="bg-forest-deep pt-32 pb-14 text-ivory md:pt-40">
        <Container>
          <p className="eyebrow !text-gold">{dict.planner.savedTitle}</p>
          <h1 className="display-lg mt-3 !text-ivory">{dict.planner.result}</h1>
          <p className="mt-4 text-ivory/70">
            {plan.input.travelDate ? `${formatDate(plan.input.travelDate, lang, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · ` : ""}
            {dict.planner.travellers}: {plan.input.travellers} · {dict.planner.modes[plan.input.mode]}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href={`/api/v1/itineraries/${token}/pdf`} className="btn btn-gold"><Download size={14} /> {dict.planner.download}</a>
            <Link href={localePath(lang, "/journey-planner")} className="btn btn-ghost-light">{dict.planner.newPlan}</Link>
          </div>
        </Container>
      </section>
      <Container className="py-16">
        <ItineraryView plan={plan} locale={lang} dict={dict.planner} templeBase={localePath(lang, "/temples")} />
      </Container>
    </>
  );
}
