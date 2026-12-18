import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale, pick } from "@/lib/i18n";
import { isIsoDate } from "@/lib/dates";
import { siteContext } from "@/server/site";
import { integrations } from "@/server/env";
import { listPublishedRooms } from "@/server/services/rooms";
import { Container } from "@/components/site/Section";
import { BookingFlow } from "@/components/booking/BookingFlow";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/book">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const { dict } = await siteContext(lang);
  return { title: dict.booking.title, robots: { index: false } };
}

const num = (v: unknown, d: number, max: number) => {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isInteger(n) && n >= 0 && n <= max ? n : d;
};
const str = (v: unknown) => (typeof v === "string" ? v : "");

export default async function BookPage({ params, searchParams }: PageProps<"/[lang]/book">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const sp = await searchParams;
  const { dict, settings } = await siteContext(lang);
  const rooms = await listPublishedRooms();
  const checkIn = str(sp.checkIn);
  const checkOut = str(sp.checkOut);
  const room = rooms.some((r) => r.slug === str(sp.room)) ? str(sp.room) : "";
  const initial =
    isIsoDate(checkIn) && isIsoDate(checkOut) && checkOut > checkIn
      ? { checkIn, checkOut, adults: Math.max(1, num(sp.adults, 2, 20)), children: num(sp.children, 0, 20), room }
      : null;
  const rules = lang === "ta" && settings.house_rules.items_ta.length ? settings.house_rules.items_ta : settings.house_rules.items_en;
  const cancellation = lang === "ta" && settings.cancellation.summary_ta ? settings.cancellation.summary_ta : settings.cancellation.summary_en;

  return (
    <>
      <section className="bg-forest-deep pt-32 pb-14 text-ivory md:pt-40">
        <Container>
          <p className="eyebrow !text-gold">{dict.nav.book}</p>
          <h1 className="display-lg mt-3 !text-ivory">{dict.booking.title}</h1>
        </Container>
      </section>
      <Container className="py-14">
        <BookingFlow
          locale={lang}
          dict={{ booking: dict.booking, search: dict.search, common: dict.common, rooms: dict.rooms }}
          rooms={rooms.map((r) => ({ slug: r.slug, name: pick(r, "name", lang) }))}
          initial={initial ? { ...initial, room: initial.room || "" } : null}
          holdMinutes={settings.booking.hold_minutes}
          policies={[...rules, cancellation]}
          paymentsReady={integrations.razorpay()}
        />
      </Container>
    </>
  );
}
