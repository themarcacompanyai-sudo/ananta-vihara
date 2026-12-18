import {collections} from "@/lib/collections";
import {alternates} from "@/server/seo";
export async function generateMetadata({params}:PageProps<"/[lang]">){const {lang}=await params;return isLocale(lang)?{alternates:alternates(lang,"/")}:{}}
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Compass, MapPinned, Milestone, ArrowUpRight, ArrowRight, Leaf, Landmark, Route, Car, Phone, MessageCircle, Mail, MapPin, Quote } from "lucide-react";
import { isLocale, localePath, t } from "@/lib/i18n";
import { siteContext } from "@/server/site";
import { listPublishedRooms } from "@/server/services/rooms";
import { galleryItems, listPublicTemples, listPublishedArticles, listPublishedReviews, listUpcomingFestivals } from "@/server/services/content";
import { destinationItem, festivalSlide, propertyPoint, roomCard } from "@/server/view-models";
import { Hero } from "@/components/site/Hero";
import { RoomCard } from "@/components/site/RoomCard";
import { SacredDestinations } from "@/components/site/SacredDestinations";
import { FestivalCarousel } from "@/components/site/FestivalCarousel";
import { Gallery } from "@/components/site/Gallery";
import { ArticleCard } from "@/components/site/ArticleCard";
import { Container, SectionHeading } from "@/components/site/Section";
import { Reveal } from "@/components/site/Reveal";
import { directionsUrl } from "@/lib/geo";
import { lodgingJsonLd, JsonLd } from "@/server/seo";

export const dynamic = "force-dynamic";

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const { settings, dict } = await siteContext(lang);
  const [rooms, temples, festivals, articles, reviews, gallery] = await Promise.all([
    listPublishedRooms(),
    listPublicTemples(),
    listUpcomingFestivals(8),
    listPublishedArticles({ limit: 3 }),
    listPublishedReviews(6),
    galleryItems(),
  ]);
  const property = propertyPoint(settings);
  const guideIcons=[Milestone,Compass,MapPinned];
  const experienceIcons = [Leaf, Landmark, Route, Car];
  const p = settings.property;
  const nearby = temples.slice(0, 9);
  const navaTirupatiCount = temples.filter((x) => x.category === "nava_tirupati").length;

  return (
    <>
      <JsonLd data={await lodgingJsonLd(lang, rooms)} />
      <Hero locale={lang} dict={dict.hero}/>
      <nav aria-label={lang==="ta"?"வழிகாட்டிகள்":"Explore guides"} className="guide-strip">
        <Container className="grid md:grid-cols-3">
          {Object.entries(collections).map(([key,c],i)=>{
            const Icon=guideIcons[i];
            return <Link key={key} href={localePath(lang,"/"+key)} className="group flex items-start gap-4">
              <Icon size={30} strokeWidth={1.35} className="mt-1 shrink-0 text-[#946c35]"/>
              <div className="grow"><span className="font-display text-[1.65rem] leading-tight font-semibold text-forest">{c[lang]}</span>
              <p className="mt-2 text-sm leading-relaxed text-stone">{c.description[lang]}</p></div>
              <ArrowUpRight size={19} className="mt-2 shrink-0 text-forest transition-transform group-hover:translate-x-1 group-hover:-translate-y-1"/>
            </Link>
          })}
        </Container>
      </nav>
      {/* Sacred destinations */}
      {nearby.length > 0 && (
        <section className="bg-white py-16 md:py-24">
          <Container>
            <SectionHeading eyebrow={dict.temples.eyebrow} title={dict.temples.title} intro={dict.temples.intro} />
            <div className="mt-16">
              <SacredDestinations
                items={nearby.map((x) => destinationItem(x, settings, dict, lang))}
                property={property}
                labels={{ explore: dict.temples.explore, directions: dict.temples.directions, mapUnavailable: dict.temples.mapUnavailable, demo: dict.common.demo }}
              />
            </div>
            <Reveal className="mt-12"><Link href={localePath(lang, "/temples")} className="btn btn-ghost">{dict.temples.all}</Link></Reveal>
          </Container>
        </section>
      )}

      {/* Festivals */}
      {festivals.length > 0 && (
        <section className="relative overflow-hidden bg-forest py-28 text-ivory md:py-36 grain">
          <Container>
            <div className="flex flex-wrap items-end justify-between gap-8">
              <SectionHeading eyebrow={dict.festivals.eyebrow} title={dict.festivals.title} intro={dict.festivals.intro} light />
              <Link href={localePath(lang, "/festivals")} className="btn btn-ghost-light">{dict.festivals.viewAll}</Link>
            </div>
            <div className="mt-12">
              <FestivalCarousel slides={festivals.map((f) => festivalSlide(f, lang, dict))} labels={{ details: dict.festivals.details, prev: dict.gallery.prev, next: dict.gallery.next, demo: dict.common.demo }} />
            </div>
          </Container>
        </section>
      )}

      {/* Journal */}
      {articles.length > 0 && (
        <section className="py-16 md:py-24">
          <Container>
            <div className="flex flex-wrap items-end justify-between gap-8">
              <SectionHeading eyebrow={dict.journal.eyebrow} title={dict.journal.title} />
              <Link href={localePath(lang, "/journal")} className="link-underline inline-flex items-center gap-2 text-sm font-semibold tracking-[0.16em] text-forest uppercase">{dict.journal.all}<ArrowRight size={15} /></Link>
            </div>
            <div className="mt-16 grid gap-12 md:grid-cols-3">
              {articles.map((a, i) => (
                <Reveal key={a.id} delay={i * 0.1}><ArticleCard a={a} locale={lang} dict={dict} /></Reveal>
              ))}
            </div>
          </Container>
        </section>
      )}

      {/* Experiences */}
      <section id="experiences" className="py-16 md:py-24">
        <Container>
          <SectionHeading eyebrow={dict.experiences.eyebrow} title={dict.experiences.title} align="center" />
          <div className="mt-16 grid gap-px bg-mist sm:grid-cols-2 lg:grid-cols-4">
            {dict.experiences.items.map((it, i) => {
              const Icon = experienceIcons[i % experienceIcons.length];
              return (
                <Reveal key={it.title} delay={i * 0.08} className="group bg-ivory p-9 transition-colors duration-700 hover:bg-white">
                  <Icon className="text-gold transition-transform duration-700 group-hover:-translate-y-1" size={28} strokeWidth={1.3} />
                  <h3 className="mt-8 font-display text-[1.65rem] leading-tight">{it.title}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-stone">{it.body}</p>
                </Reveal>
              );
            })}
          </div>
        </Container>
      </section>

      {/* Brand introduction */}
      <section id="about" className="relative overflow-hidden py-28 md:py-40">
        <Container className="grid items-center gap-16 lg:grid-cols-12">
          <Reveal className="relative lg:col-span-6">
            <div className="relative aspect-[4/5] overflow-hidden">
              <Image src="/images/property/courtyard-2.jpeg" alt="The courtyard opening onto the backyard" fill sizes="(min-width:1024px) 45vw, 100vw" className="object-cover photo-grade" />
            </div>
            <div className="absolute -right-6 -bottom-10 hidden w-[46%] border-[10px] border-ivory shadow-lift md:block">
              <div className="relative aspect-[3/4]">
                <Image src="/images/property/villa-bedroom-1.jpeg" alt="A bedroom in the Villa" fill sizes="25vw" className="object-cover photo-grade" />
              </div>
            </div>
          </Reveal>
          <div className="lg:col-span-5 lg:col-start-8">
            <SectionHeading eyebrow={dict.intro.eyebrow} title={dict.intro.title} />
            <Reveal delay={0.15}>
              <p className="mt-8 text-[1.05rem] leading-[1.9] text-charcoal/85">{dict.intro.body1}</p>
              <p className="mt-5 text-[1.05rem] leading-[1.9] text-charcoal/85">{dict.intro.body2}</p>
            </Reveal>
            <Reveal delay={0.25} className="mt-12 grid grid-cols-3 gap-6 border-t border-mist pt-8">
              <div><p className="font-display text-5xl text-forest">2</p><p className="mt-1 text-xs leading-snug text-stone">{dict.intro.stat1}</p></div>
              <div><p className="font-display text-5xl text-forest">{navaTirupatiCount || 9}</p><p className="mt-1 text-xs leading-snug text-stone">{dict.intro.stat2}</p></div>
              <div><p className="font-display text-5xl text-forest">{settings.booking.check_in_time}</p><p className="mt-1 text-xs leading-snug text-stone">{dict.intro.stat3}</p></div>
            </Reveal>
          </div>
        </Container>
      </section>

      {/* Accommodation */}
      <section className="bg-cream/60 py-16 md:py-24">
        <Container>
          <div className="flex flex-wrap items-end justify-between gap-8">
            <SectionHeading eyebrow={dict.rooms.eyebrow} title={dict.rooms.title} />
            <Reveal><Link href={localePath(lang, "/accommodation")} className="link-underline inline-flex items-center gap-2 text-sm font-semibold tracking-[0.16em] text-forest uppercase">{dict.nav.stay}<ArrowRight size={15} /></Link></Reveal>
          </div>
          <div className="mt-16 grid gap-10 md:grid-cols-2">
            {rooms.map((r, i) => (
              <Reveal key={r.id} delay={i * 0.12}>
                <RoomCard
                  room={roomCard(r, lang)}
                  href={localePath(lang, `/rooms/${r.slug}`)}
                  bookHref={`${localePath(lang, "/book")}?room=${r.slug}`}
                  labels={{ from: dict.rooms.from, perNight: dict.rooms.perNight, guests: t(dict.rooms.guests, { n: r.max_occupancy }), view: dict.rooms.view, check: dict.rooms.check }}
                />
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      {/* Gallery */}
      <section className="bg-cream/60 py-16 md:py-24">
        <Container>
          <SectionHeading eyebrow={dict.gallery.eyebrow} title={dict.gallery.title} />
          <Reveal className="mt-14"><Gallery items={gallery.slice(0, 12)} labels={dict.gallery} /></Reveal>
        </Container>
      </section>

      {/* Testimonials — only verified, published reviews */}
      {reviews.length > 0 && (
        <section className="py-16 md:py-24">
          <Container>
            <SectionHeading eyebrow={dict.reviews.eyebrow} title={dict.reviews.title} align="center" />
            <div className="mt-16 grid gap-8 md:grid-cols-3">
              {reviews.slice(0, 3).map((r, i) => (
                <Reveal key={r.id} delay={i * 0.1} as="article" className="flex flex-col bg-white p-9 shadow-soft">
                  <Quote className="text-gold" size={28} strokeWidth={1.2} />
                  <blockquote className="mt-6 flex-1 font-display text-[1.35rem] leading-snug text-forest">{r.body}</blockquote>
                  <footer className="mt-8 border-t border-mist pt-5 text-sm">
                    <p className="font-semibold">{r.guest_name}</p>
                    <p className="text-stone">{t(dict.reviews.source, { source: r.source === "google" ? "Google" : r.source === "airbnb" ? "Airbnb" : "Ananta Vihara" })}{r.rating ? ` · ${"★".repeat(r.rating)}` : ""}</p>
                  </footer>
                </Reveal>
              ))}
            </div>
          </Container>
        </section>
      )}

      {/* Location */}
      <section className="bg-white py-16 md:py-24">
        <Container className="grid gap-14 lg:grid-cols-2">
          <div>
            <SectionHeading eyebrow={dict.location.eyebrow} title={dict.location.title} />
            <Reveal delay={0.1} className="mt-10 space-y-8">
              <div>
                <p className="field-label">{dict.location.address}</p>
                <p className="flex gap-2 text-[1.05rem] leading-relaxed"><MapPin className="mt-1 shrink-0 text-gold" size={18} />{p.address_line}, {p.locality}, {p.region} – {p.postal_code}</p>
              </div>
              <div>
                <p className="field-label">{dict.location.transport}</p>
                <ul className="space-y-2 text-[0.98rem] text-charcoal/85">{dict.location.transportItems.map((x) => <li key={x}>— {x}</li>)}</ul>
              </div>
              <div className="flex flex-wrap gap-3">
                <a className="btn btn-forest" href={p.google_maps_url || directionsUrl(property)} target="_blank" rel="noopener noreferrer">{dict.location.directions}</a>
                <a className="btn btn-ghost" href={`tel:${settings.contact.phones[0]?.replace(/\s/g, "")}`}><Phone size={15} />{dict.location.call}</a>
                <a className="btn btn-ghost" href={settings.contact.whatsapp_url} target="_blank" rel="noopener noreferrer"><MessageCircle size={15} />{dict.location.whatsapp}</a>
                <a className="btn btn-ghost" href={`mailto:${settings.contact.email}`}><Mail size={15} />{dict.location.email}</a>
              </div>
            </Reveal>
          </div>
          <Reveal className="relative min-h-[420px] overflow-hidden bg-cream shadow-soft">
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
      </section>

      {/* Final CTA */}
      <section className="relative overflow-hidden py-36 text-center text-ivory md:py-48">
        <Image src="/images/property/villa-bedroom-2.jpeg" alt="" fill sizes="100vw" className="object-cover photo-grade" />
        <div className="absolute inset-0 bg-forest-deep/75" />
        <Container className="relative">
          <Reveal>
            <div className="rule-gold mx-auto" />
            <h2 className="display-lg mx-auto mt-8 max-w-3xl !text-ivory">{dict.finalCta.title}</h2>
            <Link href={localePath(lang, "/book")} className="btn btn-gold mt-12">{dict.finalCta.cta}</Link>
          </Reveal>
        </Container>
      </section>
    </>
  );
}
