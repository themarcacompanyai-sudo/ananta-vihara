import Link from "next/link";
import Image from "next/image";
import { getImageProps } from "next/image";
import { notFound } from "next/navigation";
import { preload } from "react-dom";
import { ArrowRight, ArrowUpRight, Car, Landmark, Leaf, Mail, MapPin, MessageCircle, Phone, Quote, Route } from "lucide-react";
import { collections } from "@/lib/collections";
import { isLocale, localePath, pick, t, type Locale } from "@/lib/i18n";
import { directionsUrl } from "@/lib/geo";
import type { PlanSlide } from "@/lib/cinematic/resolve";
import { cn } from "@/lib/cn";
import { siteContext } from "@/server/site";
import { alternates, lodgingJsonLd, JsonLd } from "@/server/seo";
import { listPublishedRooms } from "@/server/services/rooms";
import { galleryItems, listPublicTemples, listPublishedArticles, listPublishedReviews, listUpcomingFestivals, type Temple } from "@/server/services/content";
import { getCinematicPlan } from "@/server/services/cinematic";
import { destinationItem, festivalSlide, propertyPoint, roomCard } from "@/server/view-models";
import { RoomCard } from "@/components/site/RoomCard";
import { SacredDestinations } from "@/components/site/SacredDestinations";
import { FestivalCarousel } from "@/components/site/FestivalCarousel";
import { Gallery } from "@/components/site/Gallery";
import { ArticleCard } from "@/components/site/ArticleCard";
import { Container, Ornament, SectionHeading } from "@/components/site/Section";
import { Reveal, SplitWords } from "@/components/site/Reveal";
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
  const sizes = "(min-width: 1024px) 55vw, 100vw";
  const { props } = getImageProps({ src: slide.src, alt: "", fill: true, sizes });
  preload(props.src, { as: "image", imageSrcSet: props.srcSet, imageSizes: sizes, fetchPriority: "high" });
}

/** Genuine photographs of places around Thirukolur for the guide collections. */
const COLLECTION_IMAGES: Record<keyof typeof collections, string> = {
  "pilgrimage-guides": "/images/nearby/papanasam.jpg",
  "travel-guides": "/images/nearby/vallanadu.jpg",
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
  const H = dict.heritage;
  const property = propertyPoint(settings);
  const p = settings.property;
  const nearby = temples.slice(0, 9);
  const inCircuit = (key: string) => temples.filter((x) => x.category === key || x.circuits?.includes(key));
  const navaTirupati = inCircuit("nava_tirupati");
  const navaKailasam = inCircuit("nava_kailayam");
  const experienceIcons = [Leaf, Landmark, Route, Car];
  const ta = locale === "ta";
  const storyImage = plan.story.slides[0]?.src ?? "/images/property/courtyard-1.jpeg";

  const chapters = [
    { id: "story", label: C.chapters.story, show: true },
    { id: "heritage", label: H.chapters.heritage, show: true },
    { id: "sacred-destinations", label: C.chapters.temples, show: nearby.length > 0 },
    { id: "nava-tirupati", label: H.chapters.navaTirupati, show: true },
    { id: "nava-kailasam", label: H.chapters.navaKailasam, show: true },
    { id: "destinations", label: H.chapters.destinations, show: true },
    { id: "festivals", label: C.chapters.festivals, show: festivals.length > 0 },
    { id: "stay", label: C.chapters.accommodation, show: rooms.length > 0 },
    { id: "journal", label: C.chapters.journal, show: articles.length > 0 },
    { id: "gallery", label: C.chapters.gallery, show: gallery.length > 0 || reviews.length > 0 },
    { id: "contact", label: C.chapters.contact, show: true },
  ].filter((c) => c.show);

  // Sections alternate white and ash in the order they appear.
  const surface = (id: string) => (chapters.findIndex((c) => c.id === id) % 2 === 0 ? "surface-white" : "surface-ash");

  return (
    <>
      <JsonLd data={await lodgingJsonLd(locale, rooms)} />
      <ChapterRail chapters={chapters.map(({ id, label }) => ({ id, label }))} label={C.chaptersLabel} />

      {/* 1 — Hero */}
      <HeroExperience
        lang={locale}
        nextId="story"
        copy={{
          kicker: dict.hero.eyebrow,
          headline: C.heroHeadline,
          accentWords: ta ? 0 : 1,
          sub: C.heroSub,
          primary: { label: C.heroPrimary, href: localePath(locale, "/temples") },
          secondary: { label: C.heroSecondary, href: localePath(locale, "/accommodation") },
          scroll: dict.hero.scroll,
          facts: [
            { value: "2", label: dict.intro.stat1 },
            { value: "9", label: dict.intro.stat2 },
            { value: settings.booking.check_in_time, label: dict.intro.stat3 },
          ],
        }}
      />

      {/* 2 — Introduction: the house */}
      <section id="story" className={cn("cine-chapter scroll-mt-20", surface("story"))}>
        <span id="about" className="absolute -top-20" aria-hidden="true" />
        <Container className="grid items-center gap-14 lg:grid-cols-12 lg:gap-20">
          <div className="relative lg:col-span-6">
            <Reveal variant="mask">
              <ParallaxImage src={storyImage} alt={ta ? "அனந்த விஹாரா முற்றம்" : "The courtyard at Ananta Vihara"} sizes="(min-width:1024px) 45vw, 100vw" className="aspect-[4/5] shadow-[var(--shadow-cinema)]" />
            </Reveal>
            <Reveal variant="wipe-right" delay={0.3} className="absolute -right-4 -bottom-10 hidden w-[42%] border-[8px] border-white shadow-[var(--shadow-lift)] md:block">
              <ParallaxImage src="/images/property/villa-bedroom-1.jpeg" alt={ta ? "வில்லாவின் படுக்கையறை" : "A bedroom in the Villa"} sizes="25vw" strength={8} className="aspect-[3/4]" />
            </Reveal>
          </div>
          <div className="lg:col-span-5 lg:col-start-8">
            <SectionHeading eyebrow={dict.intro.eyebrow} title={dict.intro.title} />
            <Reveal delay={0.15} className="mt-8">
              <p className="type-lead">{dict.intro.body1}</p>
              <p className="mt-5 leading-[1.85] text-stone">{dict.intro.body2}</p>
            </Reveal>
            <Reveal delay={0.25} className="mt-9">
              <Link href={localePath(locale, "/accommodation")} className="btn btn-ghost">
                {dict.nav.stay} <ArrowRight size={16} aria-hidden />
              </Link>
            </Reveal>
          </div>
        </Container>
      </section>

      {/* 3 — Heritage and spiritual location */}
      <section id="heritage" className={cn("cine-chapter scroll-mt-20", surface("heritage"))}>
        <Container>
          <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
            <div className="lg:col-span-6">
              <SectionHeading eyebrow={H.locationEyebrow} title={H.locationTitle} intro={H.locationBody} />
            </div>
            <Reveal delay={0.2} className="grid grid-cols-3 gap-6 self-end lg:col-span-5 lg:col-start-8">
              {[
                ["2", dict.intro.stat1],
                ["9", dict.intro.stat2],
                [settings.booking.check_in_time, dict.intro.stat3],
              ].map(([n, label]) => (
                <div key={label} className="cine-stat">
                  <p className="font-display text-[clamp(2.2rem,1.7rem+1.6vw,3.25rem)] leading-none text-forest">{n}</p>
                  <p className="mt-2 text-xs leading-snug font-bold text-stone">{label}</p>
                </div>
              ))}
            </Reveal>
          </div>
          <div id="experiences" className="mt-16 grid scroll-mt-28 gap-px overflow-hidden border border-mist bg-mist sm:grid-cols-2 lg:grid-cols-4">
            {dict.experiences.items.map((it, i) => {
              const Icon = experienceIcons[i % experienceIcons.length];
              return (
                <Reveal key={it.title} delay={i * 0.08} className="group bg-white p-8 transition-colors duration-700 hover:bg-ash md:p-9">
                  <Icon className="text-gold transition-transform duration-700 group-hover:-translate-y-1" size={28} strokeWidth={1.2} />
                  <h3 className="type-card mt-7">{it.title}</h3>
                  <p className="mt-3 text-[0.95rem] leading-relaxed text-stone">{it.body}</p>
                </Reveal>
              );
            })}
          </div>
        </Container>
      </section>

      {/* 4 — Nearby temple highlights (verified temples only) */}
      {nearby.length > 0 && (
        <section id="sacred-destinations" className={cn("cine-chapter scroll-mt-20", surface("sacred-destinations"))}>
          <Container>
            <div className="flex flex-wrap items-end justify-between gap-8">
              <SectionHeading eyebrow={dict.temples.eyebrow} title={dict.temples.title} intro={dict.temples.intro} />
              <Reveal>
                <Link href={localePath(locale, "/temples")} className="btn btn-ghost">
                  {dict.temples.all} <ArrowRight size={16} aria-hidden />
                </Link>
              </Reveal>
            </div>
            <Reveal variant="curtain" className="paper mt-14 border border-mist p-4 sm:p-6 md:p-9">
              <SacredDestinations
                items={nearby.map((x) => destinationItem(x, settings, dict, locale))}
                property={property}
                labels={{ explore: dict.temples.explore, directions: dict.temples.directions, mapUnavailable: dict.temples.mapUnavailable, demo: dict.common.demo }}
              />
            </Reveal>
          </Container>
        </section>
      )}

      {/* 5 — Nava Tirupati */}
      <CircuitSection
        id="nava-tirupati"
        className={surface("nava-tirupati")}
        numeral="IX"
        eyebrow={H.chapters.navaTirupati}
        title={H.navaTirupatiTitle}
        body={H.navaTirupatiBody}
        temples={navaTirupati}
        locale={locale}
        labels={{ list: H.listTitle, empty: H.listEmpty, cta: H.navaTirupatiCta, guide: H.circuitGuide }}
        href={localePath(locale, "/temples?circuit=nava_tirupati")}
        guideHref={localePath(locale, "/pilgrimage-guides")}
      />

      {/* 6 — Nava Kailasam */}
      <CircuitSection
        id="nava-kailasam"
        className={surface("nava-kailasam")}
        numeral="IX"
        eyebrow={H.chapters.navaKailasam}
        title={H.navaKailasamTitle}
        body={H.navaKailasamBody}
        temples={navaKailasam}
        locale={locale}
        labels={{ list: H.listTitle, empty: H.listEmpty, cta: H.navaKailasamCta, guide: H.circuitGuide }}
        href={localePath(locale, "/temples?circuit=nava_kailayam")}
        guideHref={localePath(locale, "/pilgrimage-guides")}
        mirrored
      />

      {/* 7 — Nearby attractions, guides and the planner */}
      <section id="destinations" className={cn("cine-chapter scroll-mt-20", surface("destinations"))}>
        <Container>
          <SectionHeading eyebrow={H.chapters.destinations} title={H.destinationsTitle} intro={H.destinationsIntro} />
          <nav aria-label={ta ? "வழிகாட்டிகள்" : "Explore guides"} className="mt-14 grid gap-6 md:grid-cols-3">
            {(Object.keys(collections) as Array<keyof typeof collections>).map((key, i) => {
              const c = collections[key];
              return (
                <Reveal key={key} variant={i === 1 ? "mask" : i === 0 ? "wipe-left" : "wipe-right"} delay={i * 0.1} className="h-full">
                  <CinematicCard
                    href={localePath(locale, `/${key}`)}
                    title={c[locale]}
                    eyebrow={String(i + 1).padStart(2, "0")}
                    summary={c.description[locale]}
                    cta={C.readGuides}
                    image={{ src: COLLECTION_IMAGES[key], alt: "" }}
                    aspect="aspect-[16/11]"
                    surface="paper"
                    className="h-full"
                  />
                </Reveal>
              );
            })}
          </nav>
          <Reveal className="glass-panel mt-6 flex flex-col items-start justify-between gap-6 p-7 md:flex-row md:items-center md:p-9">
            <div className="max-w-2xl">
              <h3 className="type-card">{C.plannerTitle}</h3>
              <p className="mt-3 text-[0.98rem] leading-relaxed text-stone">{C.plannerBody}</p>
            </div>
            <Link href={localePath(locale, "/journey-planner")} className="btn btn-gold shrink-0">
              <Route size={17} aria-hidden /> {C.plannerCta}
            </Link>
          </Reveal>
        </Container>
      </section>

      {/* 8 — Festivals (real calendar entries only) */}
      {festivals.length > 0 && (
        <section id="festivals" className={cn("cine-chapter scroll-mt-20", surface("festivals"))}>
          <Container>
            <div className="flex flex-wrap items-end justify-between gap-8">
              <SectionHeading eyebrow={dict.festivals.eyebrow} title={dict.festivals.title} intro={dict.festivals.intro} />
              <Reveal>
                <Link href={localePath(locale, "/festivals")} className="btn btn-ghost">
                  {dict.festivals.viewAll} <ArrowRight size={16} aria-hidden />
                </Link>
              </Reveal>
            </div>
            <Reveal className="mt-12">
              <FestivalCarousel slides={festivals.map((f) => festivalSlide(f, locale, dict))} labels={{ details: dict.festivals.details, prev: dict.gallery.prev, next: dict.gallery.next, demo: dict.common.demo }} />
            </Reveal>
          </Container>
        </section>
      )}

      {/* 9 — Accommodation */}
      {rooms.length > 0 && (
        <section id="stay" className={cn("cine-chapter scroll-mt-20", surface("stay"))}>
          <Container>
            <div className="flex flex-wrap items-end justify-between gap-8">
              <SectionHeading eyebrow={dict.rooms.eyebrow} title={dict.rooms.title} />
              <Reveal>
                <Link href={localePath(locale, "/accommodation")} className="btn btn-ghost">
                  {dict.nav.stay} <ArrowRight size={16} aria-hidden />
                </Link>
              </Reveal>
            </div>
            <div className="mt-14 grid gap-8 md:grid-cols-2 md:gap-10">
              {rooms.map((r, i) => (
                <Reveal key={r.id} variant={i % 2 ? "wipe-right" : "wipe-left"} delay={i * 0.12}>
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
        </section>
      )}

      {/* 10 — Latest travel articles */}
      {articles.length > 0 && (
        <section id="journal" className={cn("cine-chapter scroll-mt-20", surface("journal"))}>
          <Container>
            <div className="flex flex-wrap items-end justify-between gap-8">
              <SectionHeading eyebrow={dict.journal.eyebrow} title={dict.journal.title} />
              <Reveal>
                <Link href={localePath(locale, "/journal")} className="btn btn-ghost">
                  {dict.journal.all} <ArrowRight size={16} aria-hidden />
                </Link>
              </Reveal>
            </div>
            <div className="mt-14 grid gap-6 md:grid-cols-3">
              {articles.map((a, i) => (
                <Reveal key={a.id} delay={i * 0.1} className="h-full">
                  <ArticleCard a={a} locale={locale} dict={dict} surface="paper" />
                </Reveal>
              ))}
            </div>
          </Container>
        </section>
      )}

      {/* 11 — Gallery and verified guest reviews */}
      {(gallery.length > 0 || reviews.length > 0) && (
        <section id="gallery" className={cn("cine-chapter scroll-mt-20", surface("gallery"))}>
          <Container>
            {gallery.length > 0 && (
              <>
                <SectionHeading eyebrow={dict.gallery.eyebrow} title={dict.gallery.title} />
                <Reveal variant="fade" className="mt-14">
                  <Gallery items={gallery.slice(0, 12)} labels={dict.gallery} />
                </Reveal>
              </>
            )}
            {reviews.length > 0 && (
              <div className={gallery.length > 0 ? "mt-28" : undefined}>
                <SectionHeading eyebrow={dict.reviews.eyebrow} title={dict.reviews.title} align="center" />
                <div className="mt-14 grid gap-6 md:grid-cols-3">
                  {reviews.slice(0, 3).map((r, i) => (
                    <Reveal key={r.id} delay={i * 0.1} as="article" className="glass-panel flex flex-col p-8 md:p-9">
                      <Quote className="text-gold" size={26} strokeWidth={1.2} aria-hidden />
                      <blockquote className="mt-6 flex-1 font-display text-[1.35rem] leading-snug text-forest italic">{r.body}</blockquote>
                      <footer className="mt-8 border-t border-mist pt-5 text-sm">
                        <p className="font-bold">{r.guest_name}</p>
                        <p className="text-stone">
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
        </section>
      )}

      {/* 12 — Location and contact */}
      <section id="contact" className={cn("cine-chapter scroll-mt-20", surface("contact"))}>
        <Container className="grid gap-10 lg:grid-cols-2 lg:gap-14">
          <div>
            <SectionHeading eyebrow={dict.location.eyebrow} title={dict.location.title} />
            <Reveal delay={0.1} className="mt-10 space-y-8">
              <div>
                <p className="eyebrow mb-2">{dict.location.address}</p>
                <p className="flex gap-2 text-[1.05rem] leading-relaxed">
                  <MapPin className="mt-1 shrink-0 text-gold" size={18} aria-hidden />
                  {p.address_line}, {p.locality}, {p.region} – {p.postal_code}
                </p>
              </div>
              <div>
                <p className="eyebrow mb-2">{dict.location.transport}</p>
                <ul className="space-y-2 text-[0.98rem] text-stone">
                  {dict.location.transportItems.map((x) => (
                    <li key={x} className="flex gap-3">
                      <span className="mt-[0.7em] h-px w-3 shrink-0 bg-gold" aria-hidden="true" />
                      {x}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex flex-wrap gap-3">
                <a className="btn btn-gold" href={p.google_maps_url || directionsUrl(property)} target="_blank" rel="noopener noreferrer">
                  {dict.location.directions}
                </a>
                <a className="btn btn-ghost" href={`tel:${settings.contact.phones[0]?.replace(/\s/g, "")}`}>
                  <Phone size={15} aria-hidden />
                  {dict.location.call}
                </a>
                <a className="btn btn-ghost" href={settings.contact.whatsapp_url} target="_blank" rel="noopener noreferrer">
                  <MessageCircle size={15} aria-hidden />
                  {dict.location.whatsapp}
                </a>
                <a className="btn btn-ghost" href={`mailto:${settings.contact.email}`}>
                  <Mail size={15} aria-hidden />
                  {dict.location.email}
                </a>
              </div>
            </Reveal>
          </div>
          <Reveal variant="curtain" className="relative min-h-[420px] overflow-hidden border border-mist bg-ash">
            {/* Keyless Google Maps embed by address; swap for the Maps Embed API once a key is approved. */}
            <iframe
              title="Map showing Ananta Vihara"
              src={`https://www.google.com/maps?q=${encodeURIComponent(`${p.name}, ${p.locality}, ${p.region} ${p.postal_code}`)}&output=embed`}
              className="absolute inset-0 h-full w-full border-0 grayscale-[45%]"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </Reveal>
        </Container>
      </section>

      {/* 13 — Booking invitation */}
      <section id="book" className="motif-lattice relative border-t border-mist bg-ash py-[clamp(5rem,12vh,8rem)] text-center">
        <Container>
          <Reveal variant="fade">
            <Ornament className="mx-auto" />
            <p className="eyebrow mt-8">{H.bookEyebrow}</p>
          </Reveal>
          <Reveal variant="words" delay={0.05}>
            <h2 className="type-section mx-auto mt-5 max-w-4xl">
              <SplitWords text={dict.finalCta.title} />
            </h2>
          </Reveal>
          <Reveal delay={0.2}>
            <p className="section-intro mx-auto mt-6 max-w-2xl">{H.bookBody}</p>
            <div className="mt-10 flex flex-wrap justify-center gap-3">
              <Link href={localePath(locale, "/book")} className="btn btn-gold btn-lg">
                {dict.finalCta.cta}
              </Link>
              <Link href={localePath(locale, "/contact")} className="btn btn-ghost btn-lg">
                {H.contactCta}
              </Link>
            </div>
          </Reveal>
        </Container>
      </section>
    </>
  );
}

/**
 * A temple circuit (Nava Tirupati, Nava Kailasam): a large Cinzel numeral and
 * the circuit's story on one side, its verified temples on the other. When no
 * temple of the circuit is published yet, it says so instead of inventing a list.
 */
function CircuitSection({
  id,
  className,
  numeral,
  eyebrow,
  title,
  body,
  temples,
  locale,
  labels,
  href,
  guideHref,
  mirrored = false,
}: {
  id: string;
  className: string;
  numeral: string;
  eyebrow: string;
  title: string;
  body: string;
  temples: Temple[];
  locale: Locale;
  labels: { list: string; empty: string; cta: string; guide: string };
  href: string;
  guideHref: string;
  mirrored?: boolean;
}) {
  const cover = temples.find((x) => x.cover_image_url)?.cover_image_url ?? null;
  return (
    <section id={id} className={cn("cine-chapter scroll-mt-20", className)}>
      <Container className="grid items-start gap-14 lg:grid-cols-12 lg:gap-16">
        <div className={cn("relative lg:col-span-6", mirrored && "lg:order-2 lg:col-start-7")}>
          <Reveal variant="fade" aria-hidden="true" className="pointer-events-none absolute -top-10 -left-2 font-caps text-[clamp(7rem,5rem+8vw,13rem)] leading-none text-forest/[0.06] select-none">
            {numeral}
          </Reveal>
          <div className="relative">
            <SectionHeading eyebrow={eyebrow} title={title} />
            <Reveal delay={0.15}>
              <p className="type-lead mt-7 text-stone">{body}</p>
            </Reveal>
            <Reveal delay={0.25} className="mt-9 flex flex-wrap gap-3">
              <Link href={href} className="btn btn-gold">
                {labels.cta} <ArrowRight size={16} aria-hidden />
              </Link>
              <Link href={guideHref} className="btn btn-ghost">
                {labels.guide}
              </Link>
            </Reveal>
          </div>
          {cover && (
            <Reveal variant={mirrored ? "wipe-right" : "wipe-left"} delay={0.2} className="relative mt-12 aspect-[16/10] overflow-hidden shadow-[var(--shadow-cinema)]">
              <Image src={cover} alt="" fill sizes="(min-width:1024px) 45vw, 100vw" className="object-cover photo-grade" />
            </Reveal>
          )}
        </div>
        <div className={cn("lg:col-span-5", mirrored ? "lg:order-1 lg:col-start-1" : "lg:col-start-8")}>
          <Reveal variant="fade">
            <p className="eyebrow">{labels.list}</p>
          </Reveal>
          {temples.length === 0 ? (
            <Reveal delay={0.1}>
              <p className="mt-6 border-l border-gold pl-5 text-stone">{labels.empty}</p>
            </Reveal>
          ) : (
            <ol className="mt-6 border-t border-mist">
              {temples.slice(0, 9).map((x, i) => (
                <Reveal as="li" key={x.id} delay={Math.min(i, 6) * 0.06} className="border-b border-mist">
                  <Link href={localePath(locale, `/temples/${x.slug}`)} className="group flex items-baseline gap-5 py-4 transition-colors hover:text-forest">
                    <span className="w-7 shrink-0 font-caps text-xs text-gold-deep tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                      <span className="block font-display text-[1.35rem] leading-snug font-semibold text-forest">{pick(x, "name", locale)}</span>
                      <span className="text-sm text-stone">{x.town}</span>
                    </span>
                    <ArrowUpRight size={16} className="shrink-0 text-stone transition-transform duration-500 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-gold-deep" aria-hidden />
                  </Link>
                </Reveal>
              ))}
            </ol>
          )}
        </div>
      </Container>
    </section>
  );
}
