import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale, localePath, pick, t } from "@/lib/i18n";
import { siteContext } from "@/server/site";
import { listPublishedRooms } from "@/server/services/rooms";
import { roomCard } from "@/server/view-models";
import { alternates } from "@/server/seo";
import { RoomCard } from "@/components/site/RoomCard";
import { Container, PageHero, PageSheet } from "@/components/site/Section";
import { Reveal } from "@/components/site/Reveal";
import { SearchWidget } from "@/components/booking/SearchWidget";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/accommodation">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const { dict } = await siteContext(lang);
  return { title: dict.rooms.eyebrow, description: dict.rooms.title, alternates: alternates(lang, "/accommodation") };
}

export default async function AccommodationPage({ params }: PageProps<"/[lang]/accommodation">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const { dict } = await siteContext(lang);
  const rooms = await listPublishedRooms();
  return (
    <>
      <PageHero eyebrow={dict.rooms.eyebrow} title={dict.rooms.title} intro={dict.rooms.pricesFromDb} />
      <PageSheet>
      <Container className="relative pt-10 md:pt-14">
        <SearchWidget locale={lang} dict={dict.search} variant="solid" rooms={rooms.map((r) => ({ slug: r.slug, name: pick(r, "name", lang) }))} />
      </Container>
      <Container className="grid gap-10 py-24 md:grid-cols-2">
        <h2 className="sr-only">{lang === "ta" ? "தங்குமிட வகைகள்" : "Accommodation types"}</h2>
        {rooms.map((r, i) => (
          <Reveal key={r.id} delay={i * 0.1}>
            <RoomCard
              room={roomCard(r, lang)}
              href={localePath(lang, `/rooms/${r.slug}`)}
              bookHref={`${localePath(lang, "/book")}?room=${r.slug}`}
              labels={{ from: dict.rooms.from, perNight: dict.rooms.perNight, guests: t(dict.rooms.guests, { n: r.max_occupancy }), view: dict.rooms.view, check: dict.rooms.check }}
            />
          </Reveal>
        ))}
      </Container>
      </PageSheet>
    </>
  );
}
