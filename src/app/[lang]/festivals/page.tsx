import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { isLocale, localePath, pick } from "@/lib/i18n";
import { addDays, formatDate, todayIST } from "@/lib/dates";
import { cn } from "@/lib/cn";
import { siteContext } from "@/server/site";
import { listFestivalsBetween, listUpcomingFestivals, type Festival } from "@/server/services/content";
import { festivalDates } from "@/server/view-models";
import { alternates } from "@/server/seo";
import { Container, DemoBadge, PageHero, PageSheet } from "@/components/site/Section";
import { Reveal } from "@/components/site/Reveal";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/festivals">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const { dict } = await siteContext(lang);
  return { title: dict.festivals.eyebrow, description: dict.festivals.intro, alternates: alternates(lang, "/festivals") };
}

const monthRe = /^\d{4}-(0[1-9]|1[0-2])$/;
function shiftMonth(ym: string, by: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return d.toISOString().slice(0, 7);
}

export default async function FestivalsPage({ params, searchParams }: PageProps<"/[lang]/festivals">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const sp = await searchParams;
  const { dict } = await siteContext(lang);
  const F = dict.festivals;
  const cats = F.categories as Record<string, string>;
  const today = todayIST();
  const month = typeof sp.month === "string" && monthRe.test(sp.month) ? sp.month : today.slice(0, 7);
  const category = typeof sp.category === "string" && sp.category in cats ? sp.category : "";
  const first = `${month}-01`;
  const last = addDays(`${shiftMonth(month, 1)}-01`, -1);
  const [inMonth, upcoming] = await Promise.all([listFestivalsBetween(first, last), listUpcomingFestivals(24)]);
  const filt = (l: Festival[]) => (category ? l.filter((f) => f.category === category) : l);
  const monthList = filt(inMonth);
  const upList = filt(upcoming);

  const firstDow = new Date(`${first}T00:00:00Z`).getUTCDay();
  const dim = Number(last.slice(8));
  const byDay = new Map<number, Festival[]>();
  for (const f of monthList) {
    for (let d = 1; d <= dim; d++) {
      const iso = `${month}-${String(d).padStart(2, "0")}`;
      if (f.starts_on <= iso && f.ends_on >= iso) byDay.set(d, [...(byDay.get(d) ?? []), f]);
    }
  }
  const loc = lang === "ta" ? "ta-IN" : "en-IN";
  const monthLabel = new Intl.DateTimeFormat(loc, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${first}T00:00:00Z`));
  const wd = (i: number) => new Intl.DateTimeFormat(loc, { weekday: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2023, 0, 1 + i)));
  const href = (m: string, c = category) => `${localePath(lang, "/festivals")}?month=${m}${c ? `&category=${c}` : ""}`;
  const usedCats = Object.keys(cats).filter((c) => upcoming.some((f) => f.category === c) || inMonth.some((f) => f.category === c));

  return (
    <>
      <PageHero eyebrow={F.eyebrow} title={F.title} intro={F.intro} />
      <PageSheet>
      <Container className="py-16">
        {usedCats.length > 1 && (
          <nav aria-label={F.allCategories} className="mb-10 flex flex-wrap gap-2">
            {["", ...usedCats].map((c) => (
              <Link key={c || "all"} href={href(month, c)} aria-current={c === category ? "true" : undefined} className={cn("rounded-[4px] border px-4 py-2 text-xs font-bold tracking-[0.15em] uppercase transition-colors", c === category ? "border-forest bg-forest text-ivory" : "border-mist hover:border-forest")}>
                {c ? cats[c] : F.allCategories}
              </Link>
            ))}
          </nav>
        )}

        <section aria-labelledby="cal-h" className="rounded-xl bg-white p-6 shadow-soft md:p-10">
          <div className="flex items-center justify-between">
            <Link href={href(shiftMonth(month, -1))} aria-label={F.prev} className="p-2 hover:text-gold"><ChevronLeft /></Link>
            <div className="text-center">
              <h2 id="cal-h" className="display-md">{monthLabel}</h2>
              {month !== today.slice(0, 7) && <Link href={href(today.slice(0, 7))} className="text-xs font-semibold text-gold-deep">{F.thisMonth}</Link>}
            </div>
            <Link href={href(shiftMonth(month, 1))} aria-label={F.next} className="p-2 hover:text-gold"><ChevronRight /></Link>
          </div>
          <div className="mt-8 hidden grid-cols-7 gap-px bg-mist md:grid">
            {Array.from({ length: 7 }, (_, i) => <div key={i} className="bg-ivory py-2 text-center text-xs tracking-widest text-stone uppercase">{wd(i)}</div>)}
            {Array.from({ length: firstDow }, (_, i) => <div key={`b${i}`} className="bg-ivory/50" />)}
            {Array.from({ length: dim }, (_, i) => {
              const d = i + 1;
              const iso = `${month}-${String(d).padStart(2, "0")}`;
              const evs = byDay.get(d) ?? [];
              return (
                <div key={d} className={cn("min-h-28 bg-white p-2", iso === today && "ring-1 ring-gold ring-inset")}>
                  <p className={cn("text-xs", iso < today ? "text-mist" : "text-stone")}>{d}</p>
                  <ul className="mt-1 space-y-1">
                    {evs.map((f) => (
                      <li key={f.id}>
                        <Link href={localePath(lang, `/festivals/${f.slug}`)} className="block truncate rounded-[3px] bg-forest px-2 py-1 text-[0.7rem] font-semibold text-ivory hover:bg-emerald" title={pick(f, "name", lang)}>
                          {pick(f, "name", lang)}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
            {Array.from({ length: (7 - ((firstDow + dim) % 7)) % 7 }, (_, i) => <div key={`a${i}`} className="bg-ivory/50" />)}
          </div>
          <ul className="mt-6 divide-y divide-mist md:hidden">
            {monthList.map((f) => (
              <li key={f.id} className="py-3">
                <Link href={localePath(lang, `/festivals/${f.slug}`)} className="block">
                  <p className="font-display text-lg">{pick(f, "name", lang)}</p>
                  <p className="text-sm text-stone">{festivalDates(f, lang, dict).date}</p>
                </Link>
              </li>
            ))}
          </ul>
          {monthList.length === 0 && <p className="mt-6 text-center text-sm text-stone">{F.nothingThisMonth}</p>}
        </section>

        <section className="mt-20">
          <h2 className="display-md">{F.title}</h2>
          {upList.length === 0 ? (
            <p className="mt-6 text-stone">{F.none}</p>
          ) : (
            <ul className="mt-10 grid gap-8 md:grid-cols-2 lg:grid-cols-3">
              {upList.map((f, i) => {
                const d = festivalDates(f, lang, dict);
                return (
                  <Reveal as="li" key={f.id} delay={(i % 3) * 0.08} className="group h-full overflow-hidden rounded-lg bg-white shadow-soft transition-shadow duration-700 hover:shadow-lift">
                      <Link href={localePath(lang, `/festivals/${f.slug}`)} className="block h-full">
                        <div className="relative aspect-[16/10] overflow-hidden bg-forest-deep">
                          {f.cover_image_url ? (
                            <Image src={f.cover_image_url} alt={f.cover_image_alt} fill sizes="(min-width:1024px) 33vw, (min-width:768px) 50vw, 100vw" className="object-cover photo-grade transition-transform duration-[1.4s] group-hover:scale-105" />
                          ) : (
                            <div className="grain absolute inset-0 flex flex-col justify-end bg-[radial-gradient(circle_at_20%_85%,rgb(255_196_104/0.35),transparent_45%),linear-gradient(160deg,#1d140c,#0b2923)] p-6">
                              <p className="font-display text-7xl leading-none text-gold-bright">{formatDate(f.starts_on, lang, { day: "numeric" })}</p>
                              <p className="mt-2 text-xs font-bold tracking-[0.3em] text-ivory/80 uppercase">{formatDate(f.starts_on, lang, { month: "long", year: "numeric" })}</p>
                            </div>
                          )}
                          {f.is_demo && <span className="absolute top-3 left-3"><DemoBadge label={dict.common.demo} /></span>}
                        </div>
                        <div className="p-6">
                          <p className="text-[0.7rem] font-bold tracking-[0.2em] text-gold-deep uppercase">{cats[f.category] ?? f.category} · {d.duration}</p>
                          <h3 className="type-card mt-2 group-hover:text-emerald">{pick(f, "name", lang)}</h3>
                          <p className="mt-1 text-sm text-stone">{d.date}{f.temple_name_en ? ` · ${lang === "ta" && f.temple_name_ta ? f.temple_name_ta : f.temple_name_en}` : ""}</p>
                          <p className="mt-3 line-clamp-3 text-sm text-charcoal/80">{pick(f, "summary", lang)}</p>
                        </div>
                      </Link>
                  </Reveal>
                );
              })}
            </ul>
          )}
        </section>
      </Container>
      </PageSheet>
    </>
  );
}
