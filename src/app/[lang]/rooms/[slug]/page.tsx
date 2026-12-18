import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BedDouble, Check, Clock, ShieldCheck, Users } from "lucide-react";
import { isLocale, localePath, pick, t } from "@/lib/i18n";
import { siteContext } from "@/server/site";
import { amenityLabel, coverImage, getPublishedRoom, listPublishedRooms } from "@/server/services/rooms";
import { roomCalendar } from "@/server/services/availability";
import { roomCard } from "@/server/view-models";
import { alternates, breadcrumbJsonLd, JsonLd } from "@/server/seo";
import { formatINR } from "@/lib/money";
import { todayIST } from "@/lib/dates";
import { Container, DemoBadge } from "@/components/site/Section";
import { Reveal } from "@/components/site/Reveal";
import { RoomGallery } from "@/components/site/RoomGallery";
import { RoomCard } from "@/components/site/RoomCard";
import { SearchWidget } from "@/components/booking/SearchWidget";
import { AvailabilityCalendar } from "@/components/booking/AvailabilityCalendar";
import { TrackView } from "@/components/site/TrackView";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/rooms/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) return {};
  const room = await getPublishedRoom(slug);
  if (!room) return {};
  const cover = coverImage(room);
  return {
    title: pick(room, "name", lang),
    description: pick(room, "summary", lang),
    alternates: alternates(lang, `/rooms/${slug}`),
    openGraph: { images: cover ? [cover.url] : [] },
  };
}

export default async function RoomPage({ params }: PageProps<"/[lang]/rooms/[slug]">) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const room = await getPublishedRoom(slug);
  if (!room) notFound();
  const { dict, settings } = await siteContext(lang);
  const [calendar, all] = await Promise.all([roomCalendar(room.id, todayIST(), 120), listPublishedRooms()]);
  const others = all.filter((r) => r.id !== room.id);
  const name = pick(room, "name", lang);
  const rules = lang === "ta" && settings.house_rules.items_ta.length ? settings.house_rules.items_ta : settings.house_rules.items_en;

  return (
    <>
      <TrackView event="room_view" id={room.id} />
      <JsonLd data={breadcrumbJsonLd(lang, [{ name: dict.common.home, path: "/" }, { name: dict.nav.stay, path: "/accommodation" }, { name, path: `/rooms/${slug}` }])} />
      <section className="bg-forest-deep pt-32 pb-16 text-ivory md:pt-40">
        <Container>
          <nav aria-label="Breadcrumb" className="text-xs text-ivory/50">
            <Link href={localePath(lang, "/")} className="hover:text-ivory">{dict.common.home}</Link> / <Link href={localePath(lang, "/accommodation")} className="hover:text-ivory">{dict.nav.stay}</Link> / <span className="text-ivory/80">{name}</span>
          </nav>
          <div className="mt-6 flex flex-wrap items-end justify-between gap-6">
            <div>
              {room.is_demo && <DemoBadge label={dict.common.demo} />}
              <h1 className="display-lg !text-ivory">{name}</h1>
              <p className="mt-4 max-w-2xl text-lg text-ivory/70">{pick(room, "summary", lang)}</p>
            </div>
            <div className="text-right">
              <p className="text-xs tracking-[0.25em] text-gold uppercase">{dict.rooms.from}</p>
              <p className="font-display text-5xl">{formatINR(room.base_price_paise, lang)}</p>
              <p className="text-sm text-ivory/60">{dict.rooms.perNight}</p>
            </div>
          </div>
        </Container>
      </section>

      <Container className="grid gap-14 py-16 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <RoomGallery images={room.images.map((i) => ({ url: i.url, alt: pick(i, "alt", lang) }))} />
          <Reveal className="mt-14">
            <p className="text-[1.08rem] leading-[1.9] text-charcoal/85">{pick(room, "description", lang)}</p>
          </Reveal>
          <div className="mt-12 grid gap-px bg-mist sm:grid-cols-3">
            <div className="bg-ivory p-6"><Users className="text-gold" size={22} /><p className="field-label mt-4">{dict.rooms.occupancy}</p><p>{t(dict.rooms.guests, { n: room.max_occupancy })}</p></div>
            <div className="bg-ivory p-6"><BedDouble className="text-gold" size={22} /><p className="field-label mt-4">{dict.rooms.beds}</p><p>{pick(room, "bed_configuration", lang)}</p></div>
            <div className="bg-ivory p-6"><Clock className="text-gold" size={22} /><p className="field-label mt-4">{dict.rooms.policies}</p><p className="text-sm">{t(dict.rooms.checkInOut, { in: settings.booking.check_in_time, out: settings.booking.check_out_time })}</p></div>
          </div>
          <section className="mt-14">
            <h2 className="display-md">{dict.rooms.amenities}</h2>
            <ul className="mt-6 grid gap-x-8 gap-y-3 sm:grid-cols-2">
              {room.amenities.map((a) => <li key={a} className="flex items-center gap-3 border-b border-mist pb-3"><Check size={16} className="text-gold" />{amenityLabel(a, lang)}</li>)}
            </ul>
          </section>
          <section className="mt-14">
            <h2 className="display-md">{dict.rooms.policies}</h2>
            <ul className="mt-6 space-y-3 text-charcoal/85">
              {rules.map((r) => <li key={r} className="flex gap-3"><ShieldCheck size={18} className="mt-0.5 shrink-0 text-gold" />{r}</li>)}
              <li className="flex gap-3"><ShieldCheck size={18} className="mt-0.5 shrink-0 text-gold" />{lang === "ta" && settings.cancellation.summary_ta ? settings.cancellation.summary_ta : settings.cancellation.summary_en}</li>
            </ul>
          </section>
        </div>
        <aside className="lg:col-span-4">
          <div className="sticky top-24 space-y-6">
            <div className="bg-forest p-6 text-ivory">
              <p className="font-display text-2xl">{dict.rooms.reserve}</p>
              <p className="mt-2 text-sm text-ivory/60">{dict.rooms.pricesFromDb}</p>
              <div className="mt-5">
                <SearchWidget locale={lang} dict={dict.search} rooms={[{ slug: room.slug, name }]} defaults={{ room: room.slug, adults: Math.min(2, room.max_adults) }} variant="glass" compact />
              </div>
            </div>
            <div>
              <p className="eyebrow mb-3">{dict.rooms.availability}</p>
              <AvailabilityCalendar days={calendar} locale={lang} labels={{ free: dict.rooms.calendarLegendFree, booked: dict.rooms.calendarLegendBooked }} />
            </div>
          </div>
        </aside>
      </Container>

      {others.length > 0 && (
        <section className="bg-cream/60 py-24">
          <Container>
            <h2 className="display-md">{dict.rooms.similar}</h2>
            <div className="mt-10 grid gap-10 md:grid-cols-2">
              {others.map((r) => (
                <RoomCard key={r.id} room={roomCard(r, lang)} href={localePath(lang, `/rooms/${r.slug}`)} bookHref={`${localePath(lang, "/book")}?room=${r.slug}`} labels={{ from: dict.rooms.from, perNight: dict.rooms.perNight, guests: t(dict.rooms.guests, { n: r.max_occupancy }), view: dict.rooms.view, check: dict.rooms.check }} />
              ))}
            </div>
          </Container>
        </section>
      )}
    </>
  );
}
