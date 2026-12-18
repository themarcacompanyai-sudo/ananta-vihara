import {collections} from "@/lib/collections";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowUpRight, Clock, ExternalLink, MapPin, Navigation, Route } from "lucide-react";
import { isLocale, localePath, pick, t } from "@/lib/i18n";
import { formatDate } from "@/lib/dates";
import { siteContext } from "@/server/site";
import { festivalsForTemple, getPublicTemple, listPublicTemples, listPublishedArticles } from "@/server/services/content";
import { destinationItem, distanceLabel, festivalSlide, propertyPoint } from "@/server/view-models";
import { absoluteUrl, alternates, breadcrumbJsonLd, JsonLd } from "@/server/seo";
import { Container, DemoBadge } from "@/components/site/Section";
import { Reveal } from "@/components/site/Reveal";
import { TempleMap } from "@/components/site/TempleMap";
import { ArticleCard } from "@/components/site/ArticleCard";
import { TrackView } from "@/components/site/TrackView";
import { SaveTempleButton } from "@/components/account/forms";
import { getSessionUser } from "@/server/auth/session";
import { isTempleSaved } from "@/server/services/account";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/temples/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) return {};
  const tp = await getPublicTemple(slug);
  if (!tp) return {};
  return {
    title: pick(tp, "name", lang),
    description: pick(tp, "intro", lang).slice(0, 160),
    alternates: alternates(lang, `/temples/${slug}`),
    openGraph: { title:pick(tp,"name",lang),description:pick(tp,"intro",lang).slice(0,160),images: tp.cover_image_url ? [tp.cover_image_url] : [] },
    robots: tp.is_demo ? { index: false } : undefined,
  };
}

export default async function TemplePage({ params }: PageProps<"/[lang]/temples/[slug]">) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const temple = await getPublicTemple(slug);
  if (!temple) notFound();
  const { dict, settings } = await siteContext(lang);
  const T = dict.temples;
  const [festivals, all, articles] = await Promise.all([festivalsForTemple(temple.id), listPublicTemples(), listPublishedArticles({ templeId: temple.id, limit: 3 })]);
  const related = all.filter((x) => x.id !== temple.id && (x.category === temple.category || x.circuits.some((c) => temple.circuits.includes(c)))).slice(0, 4);
  const user = await getSessionUser();
  const saved = user ? await isTempleSaved(user, temple.id) : false;
  const name = pick(temple, "name", lang);
  const otherName = lang === "ta" ? temple.name_en : temple.name_ta;
  const dest = destinationItem(temple, settings, dict, lang);
  const property = propertyPoint(settings);
  const hasCoords = temple.latitude !== null && temple.longitude !== null;
  const cats = T.categories as Record<string, string>;
  const circuit = temple.circuits[0] ?? temple.category;
  const timings = temple.timings_verified ? (temple.timings ?? []) : [];
  const sections = [
    [lang==="ta"?"கட்டிடக்கலை":"Architecture",pick(temple,"architecture",lang)],
    [lang==="ta"?"பூஜை":"Pooja", temple.timings_verified && temple.sources.some(s=>s.is_official&&s.verified_on)?pick(temple,"pooja",lang):""],
    [T.history, pick(temple, "history", lang)],
    [T.significance, pick(temple, "significance", lang)],
    [T.travel, pick(temple, "travel_info", lang)],
  ].filter(([, body]) => body);

  const ld = {
    "@context": "https://schema.org",
    "@type": ["HinduTemple", "TouristAttraction"],
    name: temple.name_en,
    alternateName: temple.name_ta || undefined,
    description: temple.intro_en,
    url: absoluteUrl(localePath(lang, `/temples/${slug}`)),
    address: { "@type": "PostalAddress", addressLocality: temple.town, addressRegion: "Tamil Nadu", addressCountry: "IN" },
    ...(temple.coordinates_verified && hasCoords ? { geo: { "@type": "GeoCoordinates", latitude: temple.latitude, longitude: temple.longitude } } : {}),
    ...(temple.cover_image_url ? { image: absoluteUrl(temple.cover_image_url) } : {}),
  };

  return (
    <>
      <TrackView event="temple_view" id={temple.id} />
      {!temple.is_demo && <JsonLd data={ld} />}
      <JsonLd data={breadcrumbJsonLd(lang, [{ name: dict.common.home, path: "/" }, { name: dict.nav.temples, path: "/temples" }, { name, path: `/temples/${slug}` }])} />

      <section className="relative overflow-hidden bg-forest-deep pt-40 pb-20 text-ivory md:pt-48">
        {temple.cover_image_url && <Image src={temple.cover_image_url} alt={temple.cover_image_alt || ""} fill priority sizes="100vw" className="object-cover opacity-35" />}
        <div className="absolute inset-0 bg-gradient-to-t from-forest-deep via-forest-deep/70 to-transparent" />
        <Container className="relative">
          <nav aria-label="Breadcrumb" className="text-xs text-ivory/50">
            <Link href={localePath(lang, "/")} className="hover:text-ivory">{dict.common.home}</Link> / <Link href={localePath(lang, "/temples")} className="hover:text-ivory">{dict.nav.temples}</Link>
          </nav>
          <p className="eyebrow mt-8 !text-gold">{cats[temple.category] ?? temple.category}</p>
          {temple.is_demo && <div className="mt-3"><DemoBadge label={dict.common.demo} /></div>}
          <h1 className="display-xl mt-4 max-w-4xl !text-ivory">{name}</h1>
          {otherName && <p lang={lang === "ta" ? "en" : "ta"} className="mt-3 font-display text-2xl text-ivory/70">{otherName}</p>}
          <div className="mt-8 flex flex-wrap gap-x-8 gap-y-2 text-sm text-ivory/75">
            {temple.deity_en && <span>{T.deity}: {pick(temple, "deity", lang)}</span>}
            <span className="flex items-center gap-2"><MapPin size={14} className="text-gold" />{temple.town}{temple.district ? `, ${temple.district}` : ""}</span>
            <span>{T.distance}: {dest.distanceLabel}</span>
          </div>
          <div className="mt-10 flex flex-wrap gap-3">
            <a href={dest.directionsHref} target="_blank" rel="noopener noreferrer" className="btn btn-gold"><Navigation size={14} /> {T.directions}</a>
            <Link href={`${localePath(lang, "/journey-planner")}?temples=${temple.slug}`} className="btn btn-ghost-light"><Route size={14} /> {T.planRoute}</Link>
            <SaveTempleButton slug={temple.slug} initial={saved} signedIn={Boolean(user)} locale={lang} labels={{ save: T.save, saved: T.saved, signIn: dict.account.saveSignIn }} />
          </div>
        </Container>
      </section>

      <Container className="grid gap-14 py-20 lg:grid-cols-12">
        <article className="lg:col-span-7">
          <Reveal>
            <p className="font-display text-2xl leading-relaxed text-forest md:text-[1.7rem]">{pick(temple, "intro", lang)}</p>
          </Reveal>
          {sections.map(([h, body]) => (
            <Reveal key={h} className="mt-14">
              <h2 className="display-md">{h}</h2>
              <div className="mt-5 space-y-4 text-[1.05rem] leading-[1.9] text-charcoal/85">
                {body.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}
              </div>
            </Reveal>
          ))}

          <section className="mt-14">
            <h2 className="display-md">{T.timings}</h2>
            {timings.length ? (
              <ul className="mt-5 divide-y divide-mist border-y border-mist">
                {timings.map((s) => (
                  <li key={s.label_en + s.opens} className="flex justify-between py-3">
                    <span>{lang === "ta" && s.label_ta ? s.label_ta : s.label_en}</span>
                    <span className="flex items-center gap-2"><Clock size={14} className="text-gold" />{s.opens} – {s.closes}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-5 flex gap-3 border-l-2 border-gold bg-cream px-4 py-3 text-sm"><AlertTriangle size={16} className="mt-0.5 shrink-0 text-gold" />{T.timingsUnverified}</p>
            )}
          </section>

          <nav className="my-8 flex flex-wrap gap-5 text-forest underline">{Object.entries(collections).map(([key,c])=><Link key={key} href={localePath(lang,"/"+key)}>{c[lang]}</Link>)}</nav>
          {temple.verified_at && <p>{lang==="ta"?"சரிபார்த்த நாள்":"Last verified"} · {new Date(temple.verified_at).toISOString().slice(0,10)}</p>}
          {temple.sources.length > 0 && (
            <section className="mt-14">
              <h2 className="eyebrow">{T.sources}</h2>
              <ul className="mt-4 space-y-2 text-sm">
                {temple.sources.map((s) => (
                  <li key={s.url + s.title}>
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="link-underline inline-flex items-center gap-2 text-forest">
                      {s.title || s.publisher} <ExternalLink size={12} />
                    </a>
                    <span className="ml-2 text-stone">
                      {s.is_official && `${T.officialSource} · `}
                      {s.verified_on && t(T.verifiedOn, { date: formatDate(s.verified_on, lang) })}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {temple.stated_distance_km !== null && temple.stated_distance_source && (
            <p className="mt-6 text-xs text-stone">{distanceLabel(temple, settings, dict)} — {t(T.statedSource, { source: temple.stated_distance_source })}</p>
          )}
          {temple.stated_distance_km === null && hasCoords && property && <p className="mt-6 text-xs text-stone">{T.straightLine}</p>}
        </article>

        <aside className="space-y-8 lg:col-span-5">
          <div className="h-[380px] overflow-hidden bg-cream">
            {hasCoords ? (
              <TempleMap
                className="h-full w-full"
                markers={[
                  ...(property ? [{ id: "property", lat: property.lat, lng: property.lng, title: property.name, kind: "property" as const }] : []),
                  { id: temple.id, lat: temple.latitude!, lng: temple.longitude!, title: name, subtitle: dest.distanceLabel, kind: "temple" as const, label: "●" },
                ]}
              />
            ) : (
              <p className="grid h-full place-items-center p-8 text-center text-sm text-stone">{T.mapUnavailable}</p>
            )}
          </div>

          {festivals.length > 0 && (
            <div className="bg-white p-7 shadow-soft">
              <p className="eyebrow">{T.upcoming}</p>
              <ul className="mt-4 divide-y divide-mist">
                {festivals.map((f) => {
                  const s = festivalSlide(f, lang, dict);
                  return (
                    <li key={f.id} className="py-4">
                      <Link href={s.href} className="group block">
                        <p className="font-display text-xl group-hover:text-forest">{s.name} {s.isDemo && <DemoBadge label={dict.common.demo} />}</p>
                        <p className="text-sm text-stone">{s.dateLabel} · {s.durationLabel}</p>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <div className="bg-forest p-7 text-ivory">
            <p className="eyebrow !text-gold">{T.routeSuggestion}</p>
            <p className="mt-3 text-sm text-ivory/75">{t(T.routeBody, { circuit: cats[circuit] ?? circuit })}</p>
            <Link href={`${localePath(lang, "/journey-planner")}?temples=${temple.slug}`} className="btn btn-gold mt-5">{T.planRoute}</Link>
            <hr className="my-6 border-ivory/15" />
            <p className="font-display text-2xl">{T.stayNearby}</p>
            <Link href={localePath(lang, "/accommodation")} className="mt-3 inline-flex items-center gap-2 text-sm text-gold hover:text-ivory">{dict.rooms.view} <ArrowUpRight size={14} /></Link>
          </div>
        </aside>
      </Container>

      {articles.length > 0 && (
        <section className="bg-cream/60 py-20">
          <Container>
            <h2 className="display-md">{dict.journal.title}</h2>
            <div className="mt-10 grid gap-8 md:grid-cols-3">
              {articles.map((a) => <ArticleCard key={a.id} a={a} locale={lang} dict={dict} />)}
            </div>
          </Container>
        </section>
      )}

      {related.length > 0 && (
        <section className="py-20">
          <Container>
            <h2 className="display-md">{T.related}</h2>
            <ul className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {related.map((r) => (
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
