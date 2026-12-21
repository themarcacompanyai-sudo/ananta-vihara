import {collections} from "@/lib/collections";
import type { Metadata } from "next";
import type { CSSProperties } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, ExternalLink, MapPin } from "lucide-react";
import { isLocale, localePath, pick, t } from "@/lib/i18n";
import { formatDate } from "@/lib/dates";
import { siteContext } from "@/server/site";
import { getPublicFestival, getPublicTemple, listPublicTemples, listPublishedArticles } from "@/server/services/content";
import { distanceLabel, festivalDates } from "@/server/view-models";
import { absoluteUrl, alternates, breadcrumbJsonLd, JsonLd } from "@/server/seo";
import { Container, DemoBadge, PageSheet } from "@/components/site/Section";
import { PageBackdrop } from "@/components/cinematic/PageBackdrop";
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

      <PageBackdrop src={f.cover_image_url} id={`festival-${f.slug}`} tone="lamp" />
      <section className="cine-mast">
        <Container className="relative grid w-full items-end gap-10 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <nav aria-label="Breadcrumb" className="cine-in text-xs font-semibold tracking-wide text-ivory/75" style={{ "--d": "0s" } as CSSProperties}>
              <Link href={localePath(lang, "/")} className="hover:text-ivory">{dict.common.home}</Link>
              <span aria-hidden="true"> / </span>
              <Link href={localePath(lang, "/festivals")} className="hover:text-ivory">{dict.nav.festivals}</Link>
            </nav>
            <p className="eyebrow cine-in mt-8" style={{ "--d": ".05s" } as CSSProperties}>{cats[f.category] ?? f.category}</p>
            {f.is_demo && <div className="mt-3"><DemoBadge label={dict.common.demo} /></div>}
            <h1 className="type-page cine-mast-title cine-in mt-4 max-w-5xl" style={{ "--d": ".1s" } as CSSProperties}>{name}</h1>
            <div className="cine-in mt-8 flex flex-wrap gap-x-8 gap-y-2 text-sm font-semibold text-ivory/85" style={{ "--d": ".18s" } as CSSProperties}>
              <span className="flex items-center gap-2"><CalendarDays size={14} className="text-gold-bright" aria-hidden />{dates.date} · {dates.duration}</span>
              {f.temple_name_en && (
                <Link href={localePath(lang, `/temples/${f.temple_slug}`)} className="flex items-center gap-2 hover:text-gold-bright">
                  <MapPin size={14} className="text-gold-bright" aria-hidden />
                  {lang === "ta" && f.temple_name_ta ? f.temple_name_ta : f.temple_name_en}
                </Link>
              )}
            </div>
          </div>
          {/* The date, set like an event poster. */}
          <div aria-hidden="true" className="glass-panel cine-in hidden min-w-44 px-8 py-7 text-center sm:block" style={{ "--d": ".26s" } as CSSProperties}>
            <p className="text-xs font-bold tracking-[0.3em] text-gold-bright uppercase">{formatDate(f.starts_on, lang, { month: "long" })}</p>
            <p className="mt-2 font-display text-[5.5rem] leading-none font-bold text-ivory">{formatDate(f.starts_on, lang, { day: "numeric" })}</p>
            <p className="mt-2 text-sm font-semibold text-ivory/80">{formatDate(f.starts_on, lang, { year: "numeric" })}</p>
          </div>
        </Container>
      </section>

      <PageSheet>
      <Container className="grid gap-14 py-20 lg:grid-cols-12">
        <article className="lg:col-span-7">
          <Reveal><p className="font-display text-2xl leading-relaxed font-semibold text-forest md:text-[1.75rem]">{pick(f, "summary", lang)}</p></Reveal>
          {pick(f, "description", lang) && (
            <div className="mt-10 space-y-4 text-[1.05rem] leading-[1.9] text-charcoal/85">
              {pick(f, "description", lang).split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}
            </div>
          )}
          {sections.map(([h, body]) => (
            <Reveal key={h} className="mt-14">
              <h2 className="type-card">{h}</h2>
              <div className="mt-5 space-y-4 text-[1.05rem] leading-[1.9] text-charcoal/85">{body.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div>
            </Reveal>
          ))}
          <nav className="my-10 flex flex-wrap gap-5 text-sm font-semibold text-forest underline decoration-gold/60 underline-offset-4">{Object.entries(collections).map(([key,c])=><Link key={key} href={localePath(lang,"/"+key)}>{c[lang]}</Link>)}</nav>
          {f.verified_at && <p className="text-sm text-stone">{lang==="ta"?"சரிபார்த்த நாள்":"Last verified"} · {new Date(f.verified_at).toISOString().slice(0,10)}</p>}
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
          <div className="scene sticky top-28 rounded-lg bg-forest p-8 text-ivory">
            <p className="font-display text-3xl leading-tight text-ivory">{F.stayCta}</p>
            <p className="mt-3 text-sm text-ivory/85">{F.stayCtaBody}</p>
            <Link href={localePath(lang, "/accommodation")} className="btn btn-gold mt-6">{dict.nav.stay}</Link>
          </div>
        </aside>
      </Container>

      {articles.length > 0 && (
        <section className="bg-cream/60 py-20">
          <Container>
            <h2 className="type-section">{dict.journal.related}</h2>
            <div className="mt-10 grid gap-8 md:grid-cols-3">{articles.map((a) => <ArticleCard key={a.id} a={a} locale={lang} dict={dict} surface="paper" />)}</div>
          </Container>
        </section>
      )}

      {nearby.length > 0 && (
        <section className="py-20">
          <Container>
            <h2 className="type-section">{F.nearby}</h2>
            <ul className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {nearby.map((r) => (
                <li key={r.id}>
                  <Link href={localePath(lang, `/temples/${r.slug}`)} className="group block h-full rounded-lg border-t-2 border-gold bg-white p-6 shadow-soft transition-shadow duration-700 hover:shadow-lift">
                    <p className="type-card group-hover:text-emerald">{pick(r, "name", lang)}</p>
                    <p className="mt-1 text-sm text-stone">{r.town} · {distanceLabel(r, settings, dict)}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </Container>
        </section>
      )}
      </PageSheet>
    </>
  );
}
