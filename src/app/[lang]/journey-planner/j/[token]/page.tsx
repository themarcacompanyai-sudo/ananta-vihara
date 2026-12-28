import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, localePath } from "@/lib/i18n";
import { formatDate } from "@/lib/dates";
import { getSessionUser } from "@/server/auth/session";
import { getJourney } from "@/server/services/journey";
import { JCOPY, put } from "@/components/journey/copy";
import { Container, PageSheet } from "@/components/site/Section";
import { SharedJourney } from "./SharedJourney";
import "../../../../avx.css";
import "../../../../journey.css";

export const dynamic = "force-dynamic";
// The link itself is the key to the page, so it stays out of search engines and referrers.
export const metadata: Metadata = { title: "Shared journey", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function SharedJourneyPage({ params, searchParams }: PageProps<"/[lang]/journey-planner/j/[token]">) {
  const { lang, token } = await params;
  if (!isLocale(lang)) notFound();
  const found = await getJourney(token);
  if (!found) notFound();
  const { journey, plan, saved, name, code } = found;
  const c = JCOPY[lang];
  const mine = (await searchParams).save === "1" && Boolean(await getSessionUser());
  return (
    <>
      <section className="cine-mast is-compact">
        <Container className="w-full">
          <p className="eyebrow">{c.shared}</p>
          <h1 className="type-page cine-mast-title mt-4">{journey.ai?.title || put(c.title, { n: journey.days.length })}</h1>
          <p className="cine-mast-intro mt-4">{put(c.planned, { d: formatDate(plan.arrival, lang, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) })}</p>
          <div className="mt-8"><Link href={localePath(lang, "/journey-planner")} className="btn btn-glass">{c.back}</Link></div>
        </Container>
      </section>
      <PageSheet>
        <Container className="py-16">
          <SharedJourney owner={name ? { name } : undefined} code={code} plan={plan} journey={journey} token={token} saved={saved} saveNow={mine && !saved} />
        </Container>
      </PageSheet>
    </>
  );
}
