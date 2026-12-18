import {collections} from "@/lib/collections";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, ExternalLink, MapPin } from "lucide-react";
import { isLocale, localePath, pick, t } from "@/lib/i18n";
import { formatDate } from "@/lib/dates";
import { siteContext } from "@/server/site";
import { getPublicFestival, getPublicTemple, listPublicTemples, listPublishedArticles } from "@/server/services/content";
import { distanceLabel, festivalDates } from "@/server/view-models";
import { absoluteUrl, alternates, breadcrumbJsonLd, JsonLd } from "@/server/seo";
import { Container, DemoBadge } from "@/components/site/Section";
import { Reveal } from "@/components/site/Reveal";
import { ArticleCard } from "@/components/site/ArticleCard";
import { TrackView } from "@/components/site/TrackView";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/festivals/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) return {};
  const f = await getPublicFestival(slug);
  if (!f) return {};
  return {
    title: pick(f, "name", lang),
    description: pick(f, "summary", lang).slice(0, 160),
    alternates: alternates(lang, `/festivals/${slug}`),
    openGraph:{title:pick(f,"name",lang),description:pick(f,"summary",lang),images:f.cover_image_url?[f.cover_image_url]:[]}, robots: f.is_demo ? { index: false } : undefined,
  };
}

export default async function FestivalPage({ params }: PageProps<"/[lang]/festivals/[slug]">) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const f = await getPublicFestival(slug);
  if (!f) notFound();
  const { dict, settings } = await siteContext(lang);
  const F = dict.festivals;
  const cats = F.categories as Record<string, string>;
  const [temple, articles, temples] = await Promise.all([
    f.temple_slug ? getPublicTemple(f.temple_slug) : null,
    listPublishedArticles({ festivalId: f.id, limit: 3 }),
    listPublicTemples(),
  ]);
  const name = pick(f, "name", lang);
  const dates = festivalDates(f, lang, dict);
  const nearby = temples.filter((x) => x.id !== f.temple_id).slice(0, 4);
  const sections = [
    [dict.temples.significance, pick(f, "significance", lang)],
    [F.celebration, pick(f, "celebration", lang)],
    [F.travel, pick(f, "travel_guidance", lang)],
  ].filter(([, b]) => b);

  const ld = {
    "@context": "https://schema.org",
    "@type": "Event",
    name,
    startDate: f.starts_on,
    endDate: f.ends_on,
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    eventStatus: "https://schema.org/EventScheduled",
    description: pick(f,"summary",lang),
    url: absoluteUrl(localePath(lang, `/festivals/${slug}`)),
    ...(temple ? { location: { "@type": "Place", name: temple.name_en, address: { "@type": "PostalAddress", addressLocality: temple.town, addressRegion: "Tamil Nadu", addressCountry: "IN" } } } : {}),
  };

  return (
    <>
      <TrackView event="festival_view" id={f.id} />
      {!f.is_demo && temple && <JsonLd data={ld} />}
      <JsonLd data={breadcrumbJsonLd(lang, [{ name: dict.common.home, path: "/" }, { name: dict.nav.festivals, path: "/festivals" }, { name, path: `/festivals/${slug}` }])} />

      <section className="relative overflow-hidden bg-forest-deep pt-40 pb-20 text-ivory md:pt-48">
        {f.cover_image_url && <Image src={f.cover_image_url} alt={f.cover_image_alt} fill priority sizes="100vw" className="object-cover opacity-35" />}
        <div className="absolute inset-0 bg-gradient-to-t from-forest-deep via-forest-deep/70 to-transparent" />
        <Container className="relative">
          <nav aria-label="Breadcrumb" className="text-xs text-ivory/50">
            <Link href={localePath(lang, "/")} className="hover:text-ivory">{dict.common.home}</Link> / <Link href={localePath(lang, "/festivals")} className="hover:text-ivory">{dict.nav.festivals}</Link>
          </nav>
          <p className="eyebrow mt-8 !text-gold">{cats[f.category] ?? f.category}</p>
          {f.is_demo && <div className="mt-3"><DemoBadge label={dict.common.demo} /></div>}
          <h1 className="display-xl mt-4 max-w-4xl !text-ivory">{name}</h1>
          <div className="mt-8 flex flex-wrap gap-x-8 gap-y-2 text-sm text-ivory/80">
            <span className="flex items-center gap-2"><CalendarDays size={14} className="text-gold" />{dates.date} · {dates.duration}</span>
            {f.temple_name_en && (
              <Link href={localePath(lang, `/temples/${f.temple_slug}`)} className="flex items-center gap-2 hover:text-gold">
                <MapPin size={14} className="text-gold" />
                {lang === "ta" && f.temple_name_ta ? f.temple_name_ta : f.temple_name_en}
              </Link>
            )}
          </div>
        </Container>
      </section>

      <Container className="grid gap-14 py-20 lg:grid-cols-12">
        <article className="lg:col-span-7">
          <Reveal><p className="font-display text-2xl leading-relaxed text-forest md:text-[1.7rem]">{pick(f, "summary", lang)}</p></Reveal>
          {pick(f, "description", lang) && (
            <div className="mt-10 space-y-4 text-[1.05rem] leading-[1.9] text-charcoal/85">
              {pick(f, "description", lang).split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}
            </div>
          )}
          {sections.map(([h, body]) => (
            <Reveal key={h} className="mt-14">
              <h2 className="display-md">{h}</h2>
              <div className="mt-5 space-y-4 text-[1.05rem] leading-[1.9] text-charcoal/85">{body.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div>
            </Reveal>
          ))}
          <nav className="my-8 flex flex-wrap gap-5 text-forest underline">{Object.entries(collections).map(([key,c])=><Link key={key} href={localePath(lang,"/"+key)}>{c[lang]}</Link>)}</nav>
          {f.verified_at && <p>{lang==="ta"?"சரிபார்த்த நாள்":"Last verified"} · {new Date(f.verified_at).toISOString().slice(0,10)}</p>}
          {(f.official_announcement_url || f.sources.length > 0) && (
            <section className="mt-14">
              <h2 className="eyebrow">{dict.temples.sources}</h2>
              <ul className="mt-4 space-y-2 text-sm">
                {f.official_announcement_url && (
                  <li><a href={f.official_announcement_url} target="_blank" rel="noopener noreferrer" className="link-underline inline-flex items-center gap-2 text-forest">{F.announcement} <ExternalLink size={12} /></a></li>
                )}
                {f.sources.map((s) => (
                  <li key={s.url + s.title}>
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="link-underline inline-flex items-center gap-2 text-forest">{s.title || s.publisher} <ExternalLink size={12} /></a>
                    {s.verified_on && <span className="ml-2 text-stone">{t(dict.temples.verifiedOn, { date: formatDate(s.verified_on, lang) })}</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </article>

        <aside className="lg:col-span-5">
          <div className="sticky top-24 bg-forest p-8 text-ivory">
            <p className="font-display text-3xl leading-tight">{F.stayCta}</p>
            <p className="mt-3 text-sm text-ivory/70">{F.stayCtaBody}</p>
            <Link href={localePath(lang, "/accommodation")} className="btn btn-ghost-light mt-6">{dict.nav.stay}</Link>
          </div>
        </aside>
      </Container>

      {articles.length > 0 && (
        <section className="bg-cream/60 py-20">
          <Container>
            <h2 className="display-md">{dict.journal.related}</h2>
            <div className="mt-10 grid gap-8 md:grid-cols-3">{articles.map((a) => <ArticleCard key={a.id} a={a} locale={lang} dict={dict} />)}</div>
          </Container>
        </section>
      )}

      {nearby.length > 0 && (
        <section className="py-20">
          <Container>
            <h2 className="display-md">{F.nearby}</h2>
            <ul className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {nearby.map((r) => (
                <li key={r.id}>
                  <Link href={localePath(lang, `/temples/${r.slug}`)} className="group block border-t border-gold pt-5">
                    <p className="font-display text-xl group-hover:text-forest">{pick(r, "name", lang)}</p>
                    <p className="mt-1 text-sm text-stone">{r.town} · {distanceLabel(r, settings, dict)}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </Container>
        </section>
      )}
    </>
  );
}
