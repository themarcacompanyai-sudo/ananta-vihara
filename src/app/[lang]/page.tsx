import Link from "next/link";
import { getImageProps } from "next/image";
import { notFound } from "next/navigation";
import { preload } from "react-dom";
import { ArrowRight, Car, Landmark, Leaf, Mail, MapPin, MessageCircle, Phone, Quote, Route } from "lucide-react";
import { collections } from "@/lib/collections";
import { isLocale, localePath, t, type Locale } from "@/lib/i18n";
import { directionsUrl } from "@/lib/geo";
import type { SceneKey } from "@/lib/cinematic/scenes";
import type { PlanSlide } from "@/lib/cinematic/resolve";
import { siteContext } from "@/server/site";
import { alternates, lodgingJsonLd, JsonLd } from "@/server/seo";
import { listPublishedRooms } from "@/server/services/rooms";
import { galleryItems, listPublicTemples, listPublishedArticles, listPublishedReviews, listUpcomingFestivals } from "@/server/services/content";
import { getCinematicPlan } from "@/server/services/cinematic";
import { destinationItem, festivalSlide, propertyPoint, roomCard } from "@/server/view-models";
import { RoomCard } from "@/components/site/RoomCard";
import { SacredDestinations } from "@/components/site/SacredDestinations";
import { FestivalCarousel } from "@/components/site/FestivalCarousel";
import { Gallery } from "@/components/site/Gallery";
import { ArticleCard } from "@/components/site/ArticleCard";
import { Container, SectionHeading } from "@/components/site/Section";
import { Reveal } from "@/components/site/Reveal";
import { BackgroundSection } from "@/components/cinematic/BackgroundSection";
import { HeroExperience } from "@/components/cinematic/HeroExperience";
import { ChapterRail } from "@/components/cinematic/ScrollProgressIndicator";
import { CinematicCard } from "@/components/cinematic/CinematicCard";
import { ParallaxImage } from "@/components/cinematic/ParallaxImage";

export async function generateMetadata({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  return isLocale(lang) ? { alternates: alternates(lang, "/") } : {};
}

export const dynamic = "force-dynamic";

/** Start the opening photograph downloading before the browser reaches it (it is the LCP element). */
function preloadOpening(slide: PlanSlide | undefined) {
  if (!slide) return;
  const sizes = slide.blur >= 6 ? "50vw" : "100vw";
  const desktop = getImageProps({ src: slide.src, alt: "", fill: true, sizes }).props;
  if (!slide.mobileSrc) {
    preload(desktop.src, { as: "image", imageSrcSet: desktop.srcSet, imageSizes: sizes, fetchPriority: "high" });
    return;
  }
  const mobile = getImageProps({ src: slide.mobileSrc, alt: "", fill: true, sizes }).props;
  preload(mobile.src, { as: "image", imageSrcSet: mobile.srcSet, imageSizes: sizes, fetchPriority: "high", media: "(max-width: 767px)" });
  preload(desktop.src, { as: "image", imageSrcSet: desktop.srcSet, imageSizes: sizes, fetchPriority: "high", media: "(min-width: 768px)" });
}

const COLLECTION_IMAGES: Record<keyof typeof collections, string> = {
  "pilgrimage-guides": "/images/nearby/temple-dawn.png",
  "travel-guides": "/images/nearby/papanasam.jpg",
  destinations: "/images/nearby/kazhugumalai.jpg",
};

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const locale: Locale = lang;
  const { settings, dict } = await siteContext(locale);
  const [rooms, temples, festivals, articles, reviews, gallery, plan] = await Promise.all([
    listPublishedRooms(),
    listPublicTemples(),
    listUpcomingFestivals(8),
    listPublishedArticles({ limit: 3 }),
    listPublishedReviews(6),
    galleryItems(),
    getCinematicPlan(),
  ]);
  preloadOpening(plan.hero.slides[0]);

  const C = dict.cinematic;
  const property = propertyPoint(settings);
  const p = settings.property;
  const nearby = temples.slice(0, 9);
  const navaTirupatiCount = temples.filter((x) => x.category === "nava_tirupati").length;
  const experienceIcons = [Leaf, Landmark, Route, Car];
  const ta = locale === "ta";

  // Chapters exist only when there is real content for them.
  const chapters: Array<{ id: string; scene: SceneKey; show: boolean }> = [
    { id: "welcome", scene: "hero", show: true },
    { id: "story", scene: "story", show: true },
    { id: "sacred-destinations", scene: "temples", show: nearby.length > 0 },
    { id: "festivals", scene: "festivals", show: festivals.length > 0 },
    { id: "pilgrimage", scene: "pilgrimage", show: true },
    { id: "stay", scene: "accommodation", show: rooms.length > 0 },
    { id: "journal", scene: "journal", show: articles.length > 0 },
    { id: "gallery", scene: "gallery", show: gallery.length > 0 || reviews.length > 0 },
    { id: "contact", scene: "contact", show: true },
  ];
  const visible = chapters.filter((c) => c.show);

  return (
    <>
      <JsonLd data={await lodgingJsonLd(locale, rooms)} />
      <ChapterRail chapters={visible.map((c) => ({ id: c.id, scene: c.scene, label: C.chapters[c.scene] }))} label={C.chaptersLabel} />

      {/* 1 — Hero */}
      <HeroExperience
        lang={locale}
        nextId="story"
        copy={{
          kicker: dict.hero.eyebrow,
          headline: C.heroHeadline,
          sub: C.heroSub,
          primary: { label: C.heroPrimary, href: localePath(locale, "/temples") },
          secondary: { label: C.heroSecondary, href: localePath(locale, "/accommodation") },
          scroll: dict.hero.scroll,
        }}
      />

      {/* 2 — Our story: the house, its setting, what a stay makes easy */}
      <BackgroundSection scene="story" id="story" className="cine-chapter">
        <Container className="grid items-center gap-14 lg:grid-cols-12 lg:gap-16">
          <Reveal className="relative lg:col-span-6" id="about">
            <ParallaxImage
              src="/images/property/courtyard-2.jpeg"
              alt="The courtyard opening onto the backyard"
              sizes="(min-width:1024px) 45vw, 100vw"
              className="aspect-[4/5] rounded-md shadow-[var(--shadow-cinema)]"
            />
            <div className="absolute -right-4 -bottom-10 hidden w-[44%] rounded-md border-[8px] border-ivory shadow-[var(--shadow-cinema)] md:block">
              <ParallaxImage src="/images/property/villa-bedroom-1.jpeg" alt="A bedroom in the Villa" sizes="25vw" strength={8} className="aspect-[3/4]" />
            </div>
          </Reveal>
          <div className="lg:col-span-5 lg:col-start-8">
            <SectionHeading eyebrow={dict.intro.eyebrow} title={dict.intro.title} />
            <Reveal delay={0.12} className="glass-panel mt-9 p-7 md:p-9">
              <p className="text-[1.04rem] leading-[1.85]">{dict.intro.body1}</p>
              <p className="mt-5 text-[1.04rem] leading-[1.85] text-[color:var(--muted)]">{dict.intro.body2}</p>
            </Reveal>
            <Reveal delay={0.22} className="mt-10 grid grid-cols-3 gap-5">
              {[
                ["2", dict.intro.stat1],
                [String(navaTirupatiCount || 9), dict.intro.stat2],
                [settings.booking.check_in_time, dict.intro.stat3],
              ].map(([n, label]) => (
                <div key={label} className="cine-stat">
                  <p className="font-display text-[clamp(2.4rem,1.8rem+2vw,3.6rem)] leading-none text-gold-bright">{n}</p>
                  <p className="mt-2 text-xs leading-snug font-semibold text-ivory/80">{label}</p>
                </div>
              ))}
            </Reveal>
          </div>
        </Container>

        <Container className="mt-28 md:mt-36">
          <div id="experiences" className="scroll-mt-28">
            <SectionHeading eyebrow={dict.experiences.eyebrow} title={dict.experiences.title} align="center" />
          </div>
          <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {dict.experiences.items.map((it, i) => {
              const Icon = experienceIcons[i % experienceIcons.length];
              return (
                <Reveal key={it.title} delay={i * 0.08} className="glass-panel group p-8 transition-colors duration-700 hover:border-gold/40">
                  <Icon className="text-gold-bright transition-transform duration-700 group-hover:-translate-y-1" size={30} strokeWidth={1.3} />
                  <h3 className="type-card mt-8">{it.title}</h3>
                  <p className="mt-3 text-[0.95rem] leading-relaxed text-[color:var(--muted)]">{it.body}</p>
                </Reveal>
              );
            })}
          </div>
        </Container>
      </BackgroundSection>

      {/* 3 — Sacred destinations */}
      {nearby.length > 0 && (
        <BackgroundSection scene="temples" id="sacred-destinations" className="cine-chapter">
          <Container>
            <div className="flex flex-wrap items-end justify-between gap-8">
              <SectionHeading eyebrow={dict.temples.eyebrow} title={dict.temples.title} intro={dict.temples.intro} />
              <Reveal>
                <Link href={localePath(locale, "/temples")} className="btn btn-glass">
                  {dict.temples.all} <ArrowRight size={16} aria-hidden />
                </Link>
              </Reveal>
            </div>
            <Reveal className="paper mt-14 rounded-xl p-4 shadow-[var(--shadow-cinema)] sm:p-6 md:p-9">
              <SacredDestinations
                items={nearby.map((x) => destinationItem(x, settings, dict, locale))}
                property={property}
                labels={{ explore: dict.temples.explore, directions: dict.temples.directions, mapUnavailable: dict.temples.mapUnavailable, demo: dict.common.demo }}
              />
            </Reveal>
          </Container>
        </BackgroundSection>
      )}

      {/* 4 — Festivals (real calendar entries only) */}
      {festivals.length > 0 && (
        <BackgroundSection scene="festivals" id="festivals" className="cine-chapter">
          <Container>
            <div className="flex flex-wrap items-end justify-between gap-8">
              <SectionHeading eyebrow={dict.festivals.eyebrow} title={dict.festivals.title} intro={dict.festivals.intro} />
              <Reveal>
                <Link href={localePath(locale, "/festivals")} className="btn btn-glass">
                  {dict.festivals.viewAll} <ArrowRight size={16} aria-hidden />
                </Link>
              </Reveal>
            </div>
            <div className="mt-12">
              <FestivalCarousel slides={festivals.map((f) => festivalSlide(f, locale, dict))} labels={{ details: dict.festivals.details, prev: dict.gallery.prev, next: dict.gallery.next, demo: dict.common.demo }} />
            </div>
          </Container>
        </BackgroundSection>
      )}

      {/* 5 — Pilgrimage */}
      <BackgroundSection scene="pilgrimage" id="pilgrimage" className="cine-chapter">
        <Container>
          <SectionHeading eyebrow={C.chapters.pilgrimage} title={C.pilgrimageTitle} intro={C.pilgrimageIntro} />
          <nav aria-label={ta ? "வழிகாட்டிகள்" : "Explore guides"} className="mt-14 grid gap-6 md:grid-cols-3">
            {(Object.keys(collections) as Array<keyof typeof collections>).map((key, i) => {
              const c = collections[key];
              return (
                <Reveal key={key} delay={i * 0.08} className="h-full">
                  <CinematicCard
                    href={localePath(locale, `/${key}`)}
                    title={c[locale]}
                    eyebrow={String(i + 1).padStart(2, "0")}
                    summary={c.description[locale]}
                    cta={C.readGuides}
                    image={{ src: COLLECTION_IMAGES[key], alt: "" }}
                    aspect="aspect-[16/11]"
                    className="h-full"
                  />
                </Reveal>
              );
            })}
          </nav>
          <Reveal className="glass-panel mt-6 flex flex-col items-start justify-between gap-6 p-7 md:flex-row md:items-center md:p-9">
            <div className="max-w-2xl">
              <h3 className="type-card">{C.plannerTitle}</h3>
              <p className="mt-3 text-[0.98rem] leading-relaxed text-[color:var(--muted)]">{C.plannerBody}</p>
            </div>
            <Link href={localePath(locale, "/journey-planner")} className="btn btn-gold shrink-0">
              <Route size={17} aria-hidden /> {C.plannerCta}
            </Link>
          </Reveal>
        </Container>
      </BackgroundSection>

      {/* 6 — Accommodation */}
      {rooms.length > 0 && (
        <BackgroundSection scene="accommodation" id="stay" className="cine-chapter">
          <Container>
            <div className="flex flex-wrap items-end justify-between gap-8">
              <SectionHeading eyebrow={dict.rooms.eyebrow} title={dict.rooms.title} />
              <Reveal>
                <Link href={localePath(locale, "/accommodation")} className="btn btn-glass">
                  {dict.nav.stay} <ArrowRight size={16} aria-hidden />
                </Link>
              </Reveal>
            </div>
            <div className="mt-14 grid gap-8 md:grid-cols-2 md:gap-10">
              {rooms.map((r, i) => (
                <Reveal key={r.id} delay={i * 0.12}>
                  <RoomCard
                    room={roomCard(r, locale)}
                    href={localePath(locale, `/rooms/${r.slug}`)}
                    bookHref={`${localePath(locale, "/book")}?room=${r.slug}`}
                    labels={{ from: dict.rooms.from, perNight: dict.rooms.perNight, guests: t(dict.rooms.guests, { n: r.max_occupancy }), view: dict.rooms.view, check: dict.rooms.check }}
                  />
                </Reveal>
              ))}
            </div>
          </Container>
        </BackgroundSection>
      )}

      {/* 7 — Travel journal */}
      {articles.length > 0 && (
        <BackgroundSection scene="journal" id="journal" className="cine-chapter">
          <Container>
            <div className="flex flex-wrap items-end justify-between gap-8">
              <SectionHeading eyebrow={dict.journal.eyebrow} title={dict.journal.title} />
              <Reveal>
                <Link href={localePath(locale, "/journal")} className="btn btn-glass">
                  {dict.journal.all} <ArrowRight size={16} aria-hidden />
                </Link>
              </Reveal>
            </div>
            <div className="mt-14 grid gap-6 md:grid-cols-3">
              {articles.map((a, i) => (
                <Reveal key={a.id} delay={i * 0.1} className="h-full">
                  <ArticleCard a={a} locale={locale} dict={dict} />
                </Reveal>
              ))}
            </div>
          </Container>
        </BackgroundSection>
      )}

      {/* 8 — Gallery and verified guest reviews */}
      {(gallery.length > 0 || reviews.length > 0) && (
        <BackgroundSection scene="gallery" id="gallery" className="cine-chapter">
          <Container>
            {gallery.length > 0 && (
              <>
                <SectionHeading eyebrow={dict.gallery.eyebrow} title={dict.gallery.title} />
                <Reveal className="mt-14">
                  <Gallery items={gallery.slice(0, 12)} labels={dict.gallery} />
                </Reveal>
              </>
            )}
            {/* Only verified, published reviews */}
            {reviews.length > 0 && (
              <div className={gallery.length > 0 ? "mt-28" : undefined}>
                <SectionHeading eyebrow={dict.reviews.eyebrow} title={dict.reviews.title} align="center" />
                <div className="mt-14 grid gap-6 md:grid-cols-3">
                  {reviews.slice(0, 3).map((r, i) => (
                    <Reveal key={r.id} delay={i * 0.1} as="article" className="glass-panel flex flex-col p-8 md:p-9">
                      <Quote className="text-gold-bright" size={28} strokeWidth={1.2} aria-hidden />
                      <blockquote className="mt-6 flex-1 font-display text-[1.4rem] leading-snug text-ivory">{r.body}</blockquote>
                      <footer className="mt-8 border-t border-gold/25 pt-5 text-sm">
                        <p className="font-semibold">{r.guest_name}</p>
                        <p className="text-[color:var(--muted)]">
                          {t(dict.reviews.source, { source: r.source === "google" ? "Google" : r.source === "airbnb" ? "Airbnb" : "Ananta Vihara" })}
                          {r.rating ? ` · ${"★".repeat(r.rating)}` : ""}
                        </p>
                      </footer>
                    </Reveal>
                  ))}
                </div>
              </div>
            )}
          </Container>
        </BackgroundSection>
      )}

      {/* 9 — Contact: location, directions and the final invitation */}
      <BackgroundSection scene="contact" id="contact" className="cine-chapter">
        <Container className="grid gap-10 lg:grid-cols-2 lg:gap-14">
          <div>
            <SectionHeading eyebrow={dict.location.eyebrow} title={dict.location.title} />
            <Reveal delay={0.1} className="glass-panel mt-10 space-y-8 p-7 md:p-9">
              <div>
                <p className="eyebrow mb-2">{dict.location.address}</p>
                <p className="flex gap-2 text-[1.05rem] leading-relaxed">
                  <MapPin className="mt-1 shrink-0 text-gold-bright" size={18} aria-hidden />
                  {p.address_line}, {p.locality}, {p.region} – {p.postal_code}
                </p>
              </div>
              <div>
                <p className="eyebrow mb-2">{dict.location.transport}</p>
                <ul className="space-y-2 text-[0.98rem] text-[color:var(--muted)]">
                  {dict.location.transportItems.map((x) => (
                    <li key={x}>— {x}</li>
                  ))}
                </ul>
              </div>
              <div className="flex flex-wrap gap-3">
                <a className="btn btn-gold" href={p.google_maps_url || directionsUrl(property)} target="_blank" rel="noopener noreferrer">
                  {dict.location.directions}
                </a>
                <a className="btn btn-glass" href={`tel:${settings.contact.phones[0]?.replace(/\s/g, "")}`}>
                  <Phone size={15} aria-hidden />
                  {dict.location.call}
                </a>
                <a className="btn btn-glass" href={settings.contact.whatsapp_url} target="_blank" rel="noopener noreferrer">
                  <MessageCircle size={15} aria-hidden />
                  {dict.location.whatsapp}
                </a>
                <a className="btn btn-glass" href={`mailto:${settings.contact.email}`}>
                  <Mail size={15} aria-hidden />
                  {dict.location.email}
                </a>
              </div>
            </Reveal>
          </div>
          <Reveal className="relative min-h-[420px] overflow-hidden rounded-xl border border-gold/20 bg-forest-deep shadow-[var(--shadow-cinema)]">
            {/* Keyless Google Maps embed by address; swap for the Maps Embed API once a key is approved. */}
            <iframe
              title="Map showing Ananta Vihara"
              src={`https://www.google.com/maps?q=${encodeURIComponent(`${p.name}, ${p.locality}, ${p.region} ${p.postal_code}`)}&output=embed`}
              className="absolute inset-0 h-full w-full border-0 grayscale-[35%]"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </Reveal>
        </Container>
        <Container className="mt-28 text-center md:mt-36">
          <Reveal>
            <div className="rule-gold mx-auto" />
            <h2 className="type-section mx-auto mt-8 max-w-4xl">{dict.finalCta.title}</h2>
            <Link href={localePath(locale, "/book")} className="btn btn-gold btn-lg mt-12">
              {dict.finalCta.cta}
            </Link>
          </Reveal>
        </Container>
      </BackgroundSection>
    </>
  );
}
