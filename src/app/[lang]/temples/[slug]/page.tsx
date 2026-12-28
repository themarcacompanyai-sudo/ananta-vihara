import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, localePath, pick, t, type Locale } from "@/lib/i18n";
import { formatDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { siteContext } from "@/server/site";
import { festivalsForTemple, getPublicTemple, listPublicTemples, listPublishedArticles } from "@/server/services/content";
import { listPublishedRooms } from "@/server/services/rooms";
import { destinationItem, distanceLabel, festivalSlide, propertyPoint } from "@/server/view-models";
import { absoluteUrl, alternates, breadcrumbJsonLd, JsonLd } from "@/server/seo";
import { isAllowedImageSrc } from "@/lib/cinematic/schema";
import { sectionFor } from "@/lib/collections";
import { TempleMap } from "@/components/site/TempleMap";
import { TrackView } from "@/components/site/TrackView";
import { SaveTempleButton } from "@/components/account/forms";
import { getSessionUser } from "@/server/auth/session";
import { isTempleSaved } from "@/server/services/account";
import { Icon } from "@/components/av/Icons";
import { avCopy, waLink } from "@/components/av/copy";
import { TemplePoints } from "@/components/av/TemplePoints";
import { TempleGuide } from "@/components/av/TempleGuide";
import { buildGuide, isHomeTemple, templeTimes } from "@/components/av/temple-guide";
import { PLACE_COLORS } from "@/components/av/media";
import { CoverPicture } from "@/components/av/CoverPicture";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/temples/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) return {};
  const tp = await getPublicTemple(slug);
  if (!tp) return {};
  const name = pick(tp, "name", lang);
  const description = (pick(tp, "intro", lang) || `${name}, ${tp.town}. ${lang === "ta" ? "கோயில் நேரம், தூரம், அருகில் தங்குமிடம்." : "Temple timings, distance from Thirukolur and a place to stay nearby."}`).slice(0, 160);
  return {
    title: name,
    description,
    alternates: alternates(lang, `/temples/${slug}`),
    openGraph: { title: name, description, images: tp.cover_image_url ? [tp.cover_image_url] : ["/images/banners/nava-tirupati.webp"] },
    robots: tp.is_demo ? { index: false } : undefined,
  };
}

const CIRCUIT_RING: Record<string, string> = { nava_tirupati: "NAVA TIRUPATI ✦ DIVYA DESAM ✦", nava_kailayam: "NAVA KAILAYAM ✦ THAMIRABARANI ✦" };

export default async function TemplePage({ params }: PageProps<"/[lang]/temples/[slug]">) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const locale: Locale = lang;
  const temple = await getPublicTemple(slug);
  if (!temple) notFound();
  const { dict, settings } = await siteContext(locale);
  const T = dict.temples;
  const c = avCopy(locale, settings.site_copy);
  const ta = locale === "ta";
  const [festivals, all, articles, rooms] = await Promise.all([festivalsForTemple(temple.id), listPublicTemples(), listPublishedArticles({ templeId: temple.id, limit: 3 }), listPublishedRooms()]);
  const user = await getSessionUser();
  const saved = user ? await isTempleSaved(user, temple.id) : false;

  const name = pick(temple, "name", locale);
  const otherName = ta ? temple.name_en : temple.name_ta;
  const dest = destinationItem(temple, settings, dict, locale);
  const property = propertyPoint(settings);
  const hasCoords = temple.latitude !== null && temple.longitude !== null;
  const cats = T.categories as Record<string, string>;
  const circuit = temple.circuits.find((x) => x in CIRCUIT_RING) ?? temple.category;
  const circuitLabel = cats[circuit] ?? cats[temple.category] ?? temple.category;
  const graha = (ta && temple.graha_ta) || temple.graha_en;
  const times = templeTimes(temple);
  const home = isHomeTemple(temple);
  const whatsapp = settings.contact.whatsapp || settings.contact.phones[0] || "";
  const intro = pick(temple, "intro", locale);
  const photos = (temple.images ?? []).filter((im) => im?.url && isAllowedImageSrc(im.url)).map((im) => ({ url: im.url, alt: im.alt || name }));
  const sections = [
    [ta ? "கட்டிடக்கலை" : "Architecture", pick(temple, "architecture", locale)],
    [ta ? "பூஜை" : "Pooja", temple.timings_verified && temple.sources.some((s) => s.is_official && s.verified_on) ? pick(temple, "pooja", locale) : ""],
    [T.history, pick(temple, "history", locale)],
    [T.significance, pick(temple, "significance", locale)],
    [T.travel, pick(temple, "travel_info", locale)],
  ].filter(([, body]) => body);
  const guide = buildGuide(all, locale, c.guide);
  const guideKey = guide.find((g) => g.items.some((i) => i.slug === temple.slug))?.key;
  const planMsg = ta ? `வணக்கம் அனந்த விஹாரா! ${name} தரிசனத்தைத் திட்டமிட உதவ முடியுமா?` : `Hi Ananta Vihara! Can you help me plan a visit to ${name}?`;
  const mapsHref = dest.directionsHref;

  const ld = {
    "@context": "https://schema.org",
    "@type": ["HinduTemple", "TouristAttraction"],
    name: temple.name_en,
    alternateName: temple.name_ta || undefined,
    description: temple.intro_en || undefined,
    url: absoluteUrl(localePath(locale, `/temples/${slug}`)),
    address: { "@type": "PostalAddress", addressLocality: temple.town, addressRegion: "Tamil Nadu", addressCountry: "IN" },
    ...(temple.coordinates_verified && hasCoords ? { geo: { "@type": "GeoCoordinates", latitude: temple.latitude, longitude: temple.longitude } } : {}),
    ...(temple.cover_image_url ? { image: absoluteUrl(temple.cover_image_url) } : {}),
  };

  return (
    <>
      <TrackView event="temple_view" id={temple.id} />
      {!temple.is_demo && <JsonLd data={ld} />}
      <JsonLd data={breadcrumbJsonLd(locale, [{ name: dict.common.home, path: "/" }, { name: dict.nav.temples, path: "/temples" }, { name, path: `/temples/${slug}` }])} />

      <section className="section guide tpage">
        <div className="wrap">
          <nav aria-label="Breadcrumb" className="crumbs">
            <Link href={localePath(locale, "/")}>{dict.common.home}</Link>
            <span aria-hidden="true">/</span>
            <Link href={localePath(locale, "/temples")}>{c.nav.temples}</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{name}</span>
          </nav>

          <div className="guide__card tcard is-in">
            {temple.cover_image_url && isAllowedImageSrc(temple.cover_image_url) && (
              <div className="floaters" aria-hidden="true">
                <div className="float float--2">
                  <Image src={temple.cover_image_url} alt="" width={130} height={130} sizes="130px" />
                </div>
              </div>
            )}
            <div className="guide__intro tcard__intro">
              <div className="seal" aria-hidden="true">
                <svg className="seal__ring" viewBox="0 0 120 120">
                  <defs>
                    <path id="av-ring-t" d="M60,60 m-47,0 a47,47 0 1,1 94,0 a47,47 0 1,1 -94,0" />
                  </defs>
                  <text>
                    <textPath href="#av-ring-t" textLength="292" lengthAdjust="spacing">
                      {CIRCUIT_RING[circuit] ?? "THIRUKOLUR ✦ TEMPLE GUIDE ✦"}
                    </textPath>
                  </text>
                </svg>
                <span className="seal__num">
                  {temple.circuit_order ?? "✦"}
                  <small>{temple.circuit_order ? (ta ? "தலம்" : "TEMPLE") : ""}</small>
                </span>
              </div>
              <div>
                <p className="guide__eyebrow">
                  {circuitLabel}
                  {graha ? ` · ${graha}` : ""}
                </p>
                <h1 className="guide__title tcard__title">{name}</h1>
                {otherName && (
                  <p className="tcard__alt" lang={ta ? "en" : "ta"}>
                    {otherName}
                  </p>
                )}
                <div className="temple__meta tcard__chips">
                  <span>
                    <Icon id="i-pin" /> {temple.town}
                    {temple.district ? `, ${temple.district}` : ""}
                  </span>
                  {temple.deity_en && (
                    <span>
                      {T.deity}: {pick(temple, "deity", locale)}
                    </span>
                  )}
                  {graha && <span>{graha}</span>}
                  <span className="dist">{home ? c.guide.walk : dest.distanceLabel}</span>
                </div>
                {intro && <p className="guide__text tcard__intro-text">{intro}</p>}
              </div>
            </div>

            <div className="tcard__times">
              {times.am || times.pm ? (
                <div className="timing">
                  <i>
                    <Icon id="i-lamp" />
                  </i>
                  {times.am && (
                    <div>
                      <small>{c.about.morning}</small>
                      <b>{times.am}</b>
                    </div>
                  )}
                  {times.am && times.pm && <span className="timing__sep" />}
                  {times.pm && (
                    <div>
                      <small>{c.about.evening}</small>
                      <b>{times.pm}</b>
                    </div>
                  )}
                </div>
              ) : (
                <p className="tcard__note">{T.timingsUnverified}</p>
              )}
              {(times.am || times.pm) && !temple.timings_verified && <p className="tcard__note">{c.guide.foot}</p>}
            </div>

            <div className="guide__foot tcard__actions">
              <a className="btn" href={mapsHref} target="_blank" rel="noopener noreferrer">
                <Icon id="i-pin" />
                {T.directions}
              </a>
              <a className="btn btn--glass" href={waLink(whatsapp, planMsg)} target="_blank" rel="noopener">
                <Icon id="i-wa" />
                {c.guide.plan}
              </a>
              <Link className="btn btn--line" href={`${localePath(locale, "/journey-planner")}?temples=${temple.slug}`}>
                {T.planRoute}
              </Link>
              <SaveTempleButton slug={temple.slug} initial={saved} signedIn={Boolean(user)} locale={locale} labels={{ save: T.save, saved: T.saved, signIn: dict.account.saveSignIn }} />
            </div>
          </div>
        </div>
      </section>

      <TemplePoints slug={temple.slug} name={name} cover={temple.cover_image_url && isAllowedImageSrc(temple.cover_image_url) ? temple.cover_image_url : null} locale={locale} />

      <section className="section tbody">
        <div className="wrap tbody__grid">
          <article className="tpaper" data-av-reveal>
            {sections.length > 0 ? (
              sections.map(([h, body]) => (
                <section key={h} className="tpaper__block">
                  <h2>{h}</h2>
                  {body.split(/\n{2,}/).map((para, i) => (
                    <p key={i}>{para}</p>
                  ))}
                </section>
              ))
            ) : (
              <section className="tpaper__block">
                <h2>{ta ? "தரிசனத் திட்டம்" : "Planning your darshan"}</h2>
                <p>
                  {ta
                    ? `${name} ${temple.town}-இல் உள்ளது${home ? ", அனந்த விஹாராவிலிருந்து 2 நிமிட நடையில்." : `, திருக்கோளூரிலிருந்து ${dest.distanceLabel}.`} புறப்படும் முன் எங்களுக்குச் செய்தி அனுப்புங்கள்; தரிசன நேரம், உடை, சிறந்த வழியை உறுதிசெய்கிறோம்.`
                    : `${name} is in ${temple.town}${home ? ", a 2-minute walk from Ananta Vihara." : `, ${dest.distanceLabel} from Thirukolur.`} Message us before you set out and we'll confirm darshan times, dress code and the best route for the day.`}
                </p>
              </section>
            )}

            <div className="tpaper__facts">
              {temple.verified_at && (
                <p>
                  {ta ? "சரிபார்த்த நாள்" : "Last reviewed"} · {new Date(temple.verified_at).toISOString().slice(0, 10)}
                </p>
              )}
              {temple.stated_distance_km !== null && temple.stated_distance_source && (
                <p>
                  {distanceLabel(temple, settings, dict)} — {t(T.statedSource, { source: temple.stated_distance_source })}
                </p>
              )}
              {temple.stated_distance_km === null && hasCoords && property && <p>{T.straightLine}</p>}
            </div>

            {temple.sources.length > 0 && (
              <section className="tpaper__sources">
                <h2>{T.sources}</h2>
                <ul>
                  {temple.sources.map((s) => (
                    <li key={s.url + s.title}>
                      <a href={s.url} target="_blank" rel="noopener noreferrer">
                        {s.title || s.publisher}
                      </a>
                      <span>
                        {s.is_official && ` · ${T.officialSource}`}
                        {s.verified_on && ` · ${t(T.verifiedOn, { date: formatDate(s.verified_on, locale) })}`}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </article>

          <aside className="tbody__aside">
            {hasCoords && (
              <div className="tmap" data-av-reveal>
                <TempleMap
                  className="h-full w-full"
                  markers={[
                    ...(property ? [{ id: "property", lat: property.lat, lng: property.lng, title: property.name, kind: "property" as const }] : []),
                    { id: temple.id, lat: temple.latitude!, lng: temple.longitude!, title: name, subtitle: dest.distanceLabel, kind: "temple" as const, label: "●" },
                  ]}
                />
              </div>
            )}
            {festivals.length > 0 && (
              <div className="tile tile--saffron tfest" data-av-reveal>
                <div className="tile__top">
                  <span className="tile__icon">
                    <Icon id="i-fest" />
                  </span>
                  <h2 className="tile__title">{T.upcoming}</h2>
                </div>
                <ul className="tile__list">
                  {festivals.map((f) => {
                    const s = festivalSlide(f, locale, dict);
                    return (
                      <li key={f.id}>
                        <Icon id="i-cal" />
                        <b>
                          <Link href={s.href}>{s.name}</Link>
                        </b>
                        <span>
                          {s.dateLabel} · {s.durationLabel}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            <div className="tile tile--navy tstay" data-av-reveal>
              <div className="tile__top">
                <span className="tile__icon">
                  <Icon id="i-home" />
                </span>
                <h2 className="tile__title">{home ? c.amenities.closestTitle : T.stayNearby}</h2>
              </div>
              <p className="tile__text">{home ? c.amenities.closestText : c.about.text2}</p>
              <ul className="tstay__rooms">
                {rooms.map((r) => (
                  <li key={r.id}>
                    <span>
                      <b>{pick(r, "name", locale)}</b>
                      <small>
                        {c.stays.from} {formatINR(r.base_price_paise, locale)} {c.stays.night}
                      </small>
                    </span>
                    <button className="btn btn--saffron btn--sm" type="button" data-book={r.slug}>
                      {c.stays.book}
                    </button>
                  </li>
                ))}
              </ul>
              <Link className="tstay__link" href={localePath(locale, "/accommodation")}>
                {dict.rooms.view} <Icon id="i-arrow" />
              </Link>
            </div>
          </aside>
        </div>
      </section>

      {photos.length > 0 && (
        <section className="section" style={{ paddingTop: 0 }}>
          <div className="wrap">
            <div className="heading" data-av-reveal>
              <span className="heading__eyebrow">{dict.cinematic.templeGallery}</span>
            </div>
            <div className="tgallery">
              {photos.map((ph, i) => (
                <figure key={ph.url} style={{ ["--r" as string]: `${i % 2 ? 1.5 : -1.5}deg` }}>
                  <Image src={ph.url} alt={ph.alt} width={480} height={360} sizes="(min-width: 990px) 30vw, 90vw" />
                </figure>
              ))}
            </div>
          </div>
        </section>
      )}

      {articles.length > 0 && (
        <section className="section" style={{ paddingTop: 0 }}>
          <div className="wrap">
            <div className="heading" data-av-reveal>
              <span className="heading__eyebrow">{dict.journal.title}</span>
            </div>
            <div className="tarticles">
              {articles.map((a, i) => (
                <Link key={a.id} className="place" href={localePath(locale, `/${sectionFor(a.category_slug)}/${a.slug}`)} style={{ ["--c" as string]: PLACE_COLORS[i % 4] }}>
                  <span className="place__img">
                    <CoverPicture src={a.cover_image_url} alt={pick(a, "cover_alt", locale)} sizes="(min-width: 990px) 30vw, 90vw" />
                  </span>
                  <span className="place__tag">{(ta && a.category_ta) || a.category_en || dict.nav.journal}</span>
                  <h3 className="place__name">{pick(a, "title", locale)}</h3>
                  <p className="place__text">{pick(a, "excerpt", locale)}</p>
                  <span className="place__link">
                    {ta ? `${a.reading_minutes} நிமிட வாசிப்பு` : `${a.reading_minutes} min read`} <Icon id="i-arrow" />
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {guide.length > 0 && (
        <section className="section guide" style={{ paddingTop: "1.5rem" }}>
          <div className="wrap">
            <TempleGuide circuits={guide} copy={c.guide} planHref={waLink(whatsapp, c.guide.planMsg)} initial={guideKey} currentSlug={temple.slug} floaters={false} />
          </div>
        </section>
      )}
    </>
  );
}
