import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, localePath, pick, type Locale } from "@/lib/i18n";
import { formatINR } from "@/lib/money";
import { sectionFor } from "@/lib/collections";
import { siteContext } from "@/server/site";
import { alternates, lodgingJsonLd, JsonLd } from "@/server/seo";
import { amenityLabel, listPublishedRooms } from "@/server/services/rooms";
import { listPublicTemples, listPublishedArticles, listPublishedReviews, listUpcomingFestivals } from "@/server/services/content";
import { festivalSlide } from "@/server/view-models";
import { Icon } from "@/components/av/Icons";
import { avCopy, fill, waLink } from "@/components/av/copy";
import { HeroStage, type HeroSlide } from "@/components/av/HeroStage";
import { TempleGuide } from "@/components/av/TempleGuide";
import { TempleMap, type MapCircuit } from "@/components/av/TempleMap";
import { templePhoto } from "@/components/av/temple-photos";
import { Rail } from "@/components/av/Rail";
import { CoverPicture } from "@/components/av/CoverPicture";
import { waLabel } from "@/lib/whatsapp-request";
import { EnquiryForm } from "@/components/av/EnquiryForm";
import { buildGuide, clock, isHomeTemple, templeTimes } from "@/components/av/temple-guide";
import { PLACE_COLORS, ROOM_COLORS, siteMedia } from "@/components/av/media";
import { HomeAdView } from "@/components/av/HomeAdView";
import { liveHomeAds } from "@/server/services/home-ads";

export async function generateMetadata({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  return isLocale(lang) ? { alternates: alternates(lang, "/") } : {};
}

export const dynamic = "force-dynamic";

function Heading({ eyebrow, title, em, text, id }: { eyebrow: string; title: string; em: string; text?: string; id?: string }) {
  return (
    <div className="heading" data-av-reveal>
      <span className="heading__eyebrow">{eyebrow}</span>
      <h2 className="heading__title" id={id}>
        {title} <em>{em}</em>
      </h2>
      {text && <p className="heading__text">{text}</p>}
    </div>
  );
}

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const locale: Locale = lang;
  const ta = locale === "ta";
  const { settings, dict } = await siteContext(locale);
  const [rooms, temples, reviews, articles, festivals, ads] = await Promise.all([
    listPublishedRooms(),
    listPublicTemples(),
    listPublishedReviews(12),
    listPublishedArticles({ limit: 6 }),
    listUpcomingFestivals(8),
    liveHomeAds(),
  ]);
  const media = siteMedia(settings.site_pictures);
  const c = avCopy(locale, settings.site_copy);
  const p = (path: string) => localePath(locale, path);
  const contact = settings.contact;
  const whatsapp = contact.whatsapp || contact.phones[0] || "";
  const callPhone = contact.phones[1] ?? contact.phones[0] ?? "";
  const checkIn = clock(settings.booking.check_in_time);
  const checkOut = clock(settings.booking.check_out_time);
  const inr = (paise: number) => formatINR(paise, locale);
  const minPrice = rooms.length ? Math.min(...rooms.map((r) => r.base_price_paise)) : 0;
  const villa = rooms.find((r) => r.max_occupancy > 2) ?? rooms[0];

  // Hero: the client's five slides, with prices from the live rates.
  const heroTargets: HeroSlide["cta"][] = [
    { label: c.hero.slides[0].cta, href: "#stays" },
    { label: c.hero.slides[1].cta, open: villa?.slug ?? "gallery" },
    { label: c.hero.slides[2].cta, href: "#temples" },
    { label: c.hero.slides[3].cta, href: "#temples" },
    { label: c.hero.slides[4].cta, href: "#nearby" },
  ];
  const slides: HeroSlide[] = c.hero.slides.map((s, i) => ({
    ...s,
    tag: fill(s.tag, { minPrice: inr(minPrice), villaPrice: villa ? inr(villa.base_price_paise) : "" }),
    scene: media.hero[i][0],
    sticker: media.hero[i][1],
    cta: heroTargets[i],
  }));

  const guide = buildGuide(temples, locale, c.guide);
  const mapCircuits: MapCircuit[] = (["nava_tirupati", "nava_kailayam"] as const).flatMap((key) => {
    const g = guide.find((x) => x.key === key);
    if (!g) return [];
    const items = g.items.map((t, i) => {
      const cover = temples.find((x) => x.slug === t.slug)?.cover_image_url;
      const photo = cover ?? templePhoto(t.slug);
      return { ...t, number: i + 1, photo, credited: !cover && photo !== null };
    });
    return [{ key, label: g.label, temples: items }];
  });
  const home = temples.find((t) => isHomeTemple(t));
  const homeTimes = home ? templeTimes(home) : { am: null, pm: null };

  const payment = settings.payment;
  // The first answer follows the payment settings unless someone has rewritten it.
  const advanceAnswer =
    settings.site_copy[locale]?.["faq.items.0.1"]
      ? c.faq.items[0][1]
      : payment.mode === "online_advance" && payment.advance_percent > 0
      ? c.faq.items[0][1].replace("30%", `${payment.advance_percent}%`)
      : payment.mode === "pay_at_property" || payment.mode === "manual"
        ? ta
          ? "முன்பணம் தேவையில்லை. செக்-இன் போது வளாகத்தில் செலுத்தலாம்."
          : "No advance payment is needed. You pay at the property at check-in."
        : ta
          ? "முழுத் தொகையையும் ஆன்லைனில் செலுத்தி முன்பதிவை உறுதிசெய்யலாம்."
          : "Your booking is confirmed when the full amount is paid online."
  ;
  const cancellation = (ta && settings.cancellation.summary_ta) || settings.cancellation.summary_en;
  const faqs = c.faq.items.map(([q, a], i) => [q, i === 0 ? advanceAnswer : fill(a, { checkIn, checkOut, cancellation })] as const);
  const rules = (ta && settings.house_rules.items_ta.length ? settings.house_rules.items_ta : settings.house_rules.items_en) ?? [];
  const average = reviews.length ? reviews.reduce((n, r) => n + (r.rating ?? 5), 0) / reviews.length : 0;
  const googleUrl = reviews.find((r) => r.source === "google" && r.source_url)?.source_url ?? settings.property.google_maps_url;
  const address = [settings.property.address_line, settings.property.locality, `${settings.property.region} ${settings.property.postal_code}`].filter(Boolean).join(", ");
  const mapQuery = encodeURIComponent(`${settings.property.name} ${settings.property.locality}`);

  return (
    <>
      <JsonLd data={await lodgingJsonLd(locale, rooms)} />

      <HeroStage slides={slides} h1={c.hero.h1} ring={c.hero.ring} label={c.hero.label} prev={c.hero.prev} next={c.hero.next} whatsappHref={waLink(whatsapp, c.hero.whatsappMsg)} />

      <div className="marquee" aria-hidden="true">
        <div className="marquee__track">
          {[0, 1].map((g) => (
            <div className="marquee__group" key={g}>
              {c.marquee.map((w, i) => (
                <span key={w} style={{ display: "contents" }}>
                  <span className="marquee__word" dangerouslySetInnerHTML={{ __html: w }} />
                  <Image className="marquee__dot" style={{ ["--r" as string]: `${i % 2 ? 6 : -6}deg` }} src={media.marquee[i]} alt="" width={96} height={96} sizes="96px" />
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* The advertisement staff publish in the admin. Without one, nothing is here. */}
      {ads.length > 0 && (
        <section className="section hads-home" aria-label={ta ? "அறிவிப்பு" : "Announcement"}>
          <div className="wrap">
            {ads.map((ad) => (
              <HomeAdView key={ad.id} ad={ad} locale={locale} />
            ))}
          </div>
        </section>
      )}

      {/* Satellite map of both temple circuits */}
      {mapCircuits.length > 0 && (
        <section className="section" id="map" style={{ paddingBottom: "1rem" }}>
          <div className="wrap">
            <Heading eyebrow={c.map.eyebrow} title={c.map.title} em={c.map.titleEm} text={c.map.text} />
            <TempleMap circuits={mapCircuits} copy={c.map} locale={locale} />
          </div>
        </section>
      )}

      {/* About */}
      <section className="section" id="about">
        <div className="wrap about">
          <div className="about__art" data-av-reveal>
            <div className="about__photo">
              <Image src={media.about[0]} alt={c.about.photoAlt} width={640} height={800} sizes="(min-width: 990px) 40vw, 100vw" />
            </div>
            <div className="about__mini">
              <Image src={media.about[1]} alt="" width={320} height={320} sizes="240px" />
            </div>
            <span className="about__note">{c.about.note}</span>
          </div>
          <div>
            <p className="about__eyebrow" data-av-reveal>{c.about.eyebrow}</p>
            <h2 className="about__title" data-av-reveal style={{ ["--i" as string]: 1 }}>
              {c.about.title} <em>{c.about.titleEm}</em>
            </h2>
            <p className="about__text" data-av-reveal style={{ ["--i" as string]: 2 }}>{c.about.text1}</p>
            <p className="about__text" data-av-reveal style={{ ["--i" as string]: 3 }}>{c.about.text2}</p>
            {(homeTimes.am || homeTimes.pm) && (
              <Link className="timing" href={home ? p(`/temples/${home.slug}`) : p("/temples")} data-av-reveal style={{ ["--i" as string]: 4 }}>
                <i>
                  <Icon id="i-lamp" />
                </i>
                {homeTimes.am && (
                  <div>
                    <small>{c.about.morning}</small>
                    <b>{homeTimes.am}</b>
                  </div>
                )}
                {homeTimes.am && homeTimes.pm && <span className="timing__sep" />}
                {homeTimes.pm && (
                  <div>
                    <small>{c.about.evening}</small>
                    <b>{homeTimes.pm}</b>
                  </div>
                )}
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Stays */}
      <section className="section" id="stays" style={{ paddingTop: "1.5rem" }}>
        <div className="wrap">
          <Heading eyebrow={c.stays.eyebrow} title={c.stays.title} em={c.stays.titleEm} text={c.stays.text} />
          <div className="stays">
            {rooms.map((r, i) => {
              const name = pick(r, "name", locale);
              const flag = r.max_occupancy > 2 ? c.stays.flags[0] : r.max_occupancy === 2 ? c.stays.flags[1] : c.stays.flags[2];
              return (
                <article key={r.id} className="stay" style={{ ["--c" as string]: ROOM_COLORS[i % ROOM_COLORS.length], ["--i" as string]: i }} data-av-reveal>
                  <button className="stay__media" type="button" data-open={r.slug} aria-label={fill(c.stays.viewPhotos, { room: name })}>
                    <span className="stay__flag">{flag}</span>
                    {r.images.slice(0, 3).map((img) => (
                      <span className="ph" key={img.id}>
                        <Image src={img.url} alt="" width={600} height={600} sizes="(min-width: 990px) 30vw, 60vw" />
                      </span>
                    ))}
                    <span className="stay__count">
                      <Icon id="i-photo" />
                      {fill(c.stays.photos, { n: r.images.length })}
                    </span>
                  </button>
                  <div className="stay__body">
                    <div className="stay__top">
                      <div>
                        <h3 className="stay__name">
                          <Link href={p(`/rooms/${r.slug}`)}>{name}</Link>
                        </h3>
                        <p className="stay__line">{pick(r, "summary", locale)}</p>
                      </div>
                      <span className="price">
                        <small>{c.stays.from}</small>
                        {inr(r.base_price_paise)}
                        <span> {c.stays.night}</span>
                      </span>
                    </div>
                    <ul className="specs">
                      <li>
                        <i>
                          <Icon id="i-users" />
                        </i>
                        {fill(c.stays.guests, { n: r.max_occupancy })}
                      </li>
                      {pick(r, "bed_configuration", locale) && (
                        <li>
                          <i>
                            <Icon id="i-bed" />
                          </i>
                          {pick(r, "bed_configuration", locale)}
                        </li>
                      )}
                    </ul>
                    <ul className="feat">
                      {r.amenities.slice(0, 6).map((a) => (
                        <li key={a}>{amenityLabel(a, locale)}</li>
                      ))}
                    </ul>
                    <div className="stay__ctas">
                      <span className="book-pair">
                        <a className="wa-dot" href={waLink(whatsapp, fill(c.stays.askMsg, { room: name }))} target="_blank" rel="noopener" aria-label={fill(c.stays.ask, { room: name })}>
                          <Icon id="i-wa" />
                        </a>
                        <button className="btn btn--saffron" type="button" data-book={r.slug}>
                          {c.stays.book}
                        </button>
                      </span>
                      <button className="btn btn--line" type="button" data-open={r.slug}>
                        {c.stays.seePhotos}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <ul className="mates">
            {c.mates.map((m, i) => (
              <li key={m.title} data-av-reveal="pop" style={{ ["--i" as string]: i }}>
                <article
                  className="mate"
                  style={{
                    ["--c" as string]: ["rgb(var(--av-saffron))", "rgb(var(--av-mist))", "rgb(var(--av-lotus))", "rgb(var(--av-sandal))"][i],
                    ...(i === 2 ? { ["--ci" as string]: "rgb(var(--av-maroon))" } : {}),
                    ["--d" as string]: `${-0.6 * i}s`,
                  }}
                >
                  <span className="mate__art">
                    <Image src={media.mates[i]} alt="" width={240} height={240} sizes="160px" />
                  </span>
                  <h3 className="mate__title">{m.title}</h3>
                  <p className="mate__text">{m.text}</p>
                </article>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Temple guide */}
      {guide.length > 0 && (
        <section className="section guide" id="temples">
          <div className="wrap">
            <TempleGuide circuits={guide} copy={c.guide} planHref={waLink(whatsapp, c.guide.planMsg)} />
            <p className="guide__all">
              <Link className="btn btn--line" href={p("/temples")}>
                {c.guide.allTemples}
                <Icon id="i-arrow" />
              </Link>
            </p>
          </div>
        </section>
      )}

      {/* Amenities */}
      <section className="section" id="amenities" style={{ paddingTop: "1.5rem" }}>
        <div className="wrap">
          <Heading eyebrow={c.amenities.eyebrow} title={c.amenities.title} em={c.amenities.titleEm} />
          <div className="bento">
            {c.amenities.tiles.map((tile, i) => (
              <article key={tile.title} className={`tile ${["tile--mist", "tile--saffron", "tile--navy"][i]}`} data-tilt data-av-reveal style={{ ["--i" as string]: i }}>
                <div className="tile__top">
                  <span className="tile__icon">
                    <Icon id={(["i-bed", "i-home", "i-chat"] as const)[i]} />
                  </span>
                  <h3 className="tile__title">{tile.title}</h3>
                </div>
                <ul className="tile__list tile__body">
                  {tile.items.map(([b, s]) => (
                    <li key={b}>
                      <Icon id="i-check" />
                      <b>{b}</b>
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
            <article className="tile tile--lotus tile--wide" data-tilt data-av-reveal style={{ ["--i" as string]: 3 }}>
              <div className="tile__top">
                <span className="tile__icon">
                  <Icon id="i-tree" />
                </span>
                <h3 className="tile__title">{c.amenities.backyardTitle}</h3>
              </div>
              <p className="tile__text tile__body">{c.amenities.backyardText}</p>
            </article>
            <article className="tile" data-tilt data-av-reveal style={{ ["--i" as string]: 4 }}>
              <div className="tile__top">
                <span className="tile__icon">
                  <Icon id="i-temple" />
                </span>
                <h3 className="tile__title">{c.amenities.closestTitle}</h3>
              </div>
              <p className="tile__text tile__body">{c.amenities.closestText}</p>
            </article>
          </div>
        </div>
      </section>

      {/* Nearby */}
      <section className="section" id="nearby" style={{ paddingTop: "1.5rem" }}>
        <div className="wrap">
          <Rail head={<Heading eyebrow={c.nearby.eyebrow} title={c.nearby.title} em={c.nearby.titleEm} />} prev={c.nearby.prev} next={c.nearby.next} arrowStyle={{ background: "rgb(var(--av-sandal))" }}>
            {c.nearby.places.map((pl, i) => (
              <Link key={pl.name} className="place" href={p("/destinations")} style={{ ["--c" as string]: PLACE_COLORS[i % 4] }}>
                <span className="place__img">
                  <Image src={media.places[i]} alt={pl.name} width={420} height={300} sizes="(min-width: 990px) 22vw, 70vw" />
                </span>
                <span className="place__tag">{pl.tag}</span>
                <h3 className="place__name">{pl.name}</h3>
                <p className="place__text">{pl.text}</p>
                <span className="place__link">
                  {c.nearby.read} <Icon id="i-arrow" />
                </span>
              </Link>
            ))}
          </Rail>
        </div>
        <div className="strip" aria-label={c.nearby.gallery}>
          <div className="strip__track">
            {[0, 1].map((g) => (
              <div className="strip__group" key={g} aria-hidden={g === 1}>
                {media.gallery.map((src, i) => (
                  <button key={i} type="button" data-open="gallery" data-start={i} style={{ ["--r" as string]: `${i % 2 ? 1.5 : -1.5}deg` }} aria-label={fill(c.nearby.openPhoto, { n: i + 1 })} tabIndex={g === 1 ? -1 : 0}>
                    <Image src={src} alt="" width={320} height={240} sizes="320px" />
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Upcoming festivals (only when the calendar has them) */}
      {festivals.length > 0 && (
        <section className="section" id="festivals" style={{ paddingTop: "1.5rem" }}>
          <div className="wrap">
            <Rail head={<Heading eyebrow={dict.nav.festivals} title={ta ? "வரவிருக்கும்" : "Upcoming"} em={ta ? "திருவிழாக்கள்" : "festivals"} />} prev={c.nearby.prev} next={c.nearby.next} arrowStyle={{ background: "rgb(var(--av-sandal))" }}>
              {festivals.map((f, i) => {
                const s = festivalSlide(f, locale, dict);
                return (
                  <Link key={s.id} className="place" href={s.href} style={{ ["--c" as string]: PLACE_COLORS[i % 4] }}>
                    <span className="place__img">
                      <Image src={s.image ?? "/images/temples/temple-festival.webp"} alt="" width={420} height={300} sizes="(min-width: 990px) 22vw, 70vw" />
                    </span>
                    <span className="place__tag">{s.dateLabel}</span>
                    <h3 className="place__name">{s.name}</h3>
                    <p className="place__text">{s.temple || s.summary}</p>
                    <span className="place__link">
                      {ta ? "விவரம்" : "Festival details"} <Icon id="i-arrow" />
                    </span>
                  </Link>
                );
              })}
            </Rail>
          </div>
        </section>
      )}

      {/* Reviews */}
      {reviews.length > 0 && (
        <section className="section reviews" id="reviews">
          <div className="wrap">
            <Rail
              head={<Heading eyebrow={c.reviews.eyebrow} title={c.reviews.title} em={c.reviews.titleEm} />}
              side={
                <a className="gbadge" href={googleUrl} target="_blank" rel="noopener" data-av-reveal="pop">
                  <b>{average.toFixed(1)}</b>
                  <span>
                    <span className="stars">★★★★★</span>
                    <small>{c.reviews.badge}</small>
                  </span>
                </a>
              }
              prev={c.nearby.prev}
              next={c.nearby.next}
            >
              {reviews.map((r) => (
                <figure className="review" style={{ margin: 0 }} key={r.id}>
                  <span className="review__stars" aria-label={fill(c.reviews.stars, { n: r.rating ?? 5 })}>
                    {"★".repeat(r.rating ?? 5)}
                  </span>
                  <blockquote className="review__text" style={{ margin: 0 }}>
                    {r.body}
                  </blockquote>
                  <figcaption className="review__who">
                    <span className="ini">{r.guest_name.trim()[0]?.toUpperCase()}</span>
                    <span>
                      <span className="review__name">{r.guest_name}</span>
                      <br />
                      <span className="review__src">{r.source === "google" ? c.reviews.source : c.reviews.direct}</span>
                    </span>
                  </figcaption>
                </figure>
              ))}
            </Rail>
          </div>
        </section>
      )}

      {/* Journal */}
      {articles.length > 0 && (
        <section className="section" id="journal" style={{ paddingTop: reviews.length ? undefined : "1.5rem" }}>
          <div className="wrap">
            <Rail head={<Heading eyebrow={dict.nav.journal} title={ta ? "பயண இதழிலிருந்து" : "From the"} em={ta ? "சமீபத்தியவை" : "travel journal"} />} prev={c.nearby.prev} next={c.nearby.next} arrowStyle={{ background: "rgb(var(--av-sandal))" }}>
              {articles.map((a, i) => (
                <Link key={a.id} className="place" href={p(`/${sectionFor(a.category_slug)}/${a.slug}`)} style={{ ["--c" as string]: PLACE_COLORS[i % 4] }}>
                  <span className="place__img">
                    <CoverPicture src={a.cover_image_url} alt={pick(a, "cover_alt", locale)} sizes="(min-width: 990px) 22vw, 70vw" />
                  </span>
                  <span className="place__tag">{(ta && a.category_ta) || a.category_en || dict.nav.journal}</span>
                  <h3 className="place__name">{pick(a, "title", locale)}</h3>
                  <p className="place__text">{pick(a, "excerpt", locale)}</p>
                  <span className="place__link">
                    {ta ? `${a.reading_minutes} நிமிட வாசிப்பு` : `${a.reading_minutes} min read`} <Icon id="i-arrow" />
                  </span>
                </Link>
              ))}
            </Rail>
          </div>
        </section>
      )}

      {/* FAQ */}
      <JsonLd data={{ "@context": "https://schema.org", "@type": "FAQPage", inLanguage: locale, mainEntity: faqs.map(([question, answer]) => ({ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer } })) }} />
      <section className="section" id="faq">
        <div className="wrap faq">
          <div className="faq__side">
            <Heading eyebrow={c.faq.eyebrow} title={c.faq.title} em={c.faq.titleEm} text={c.faq.text} />
            <a className="btn" href={waLink(whatsapp)} target="_blank" rel="noopener" data-av-reveal>
              <Icon id="i-wa" />
              {c.faq.ask}
            </a>
            <div className="faq__art" aria-hidden="true">
              <Image src={media.faq} alt="" width={300} height={300} sizes="200px" />
            </div>
          </div>
          <div className="qa" data-av-reveal>
            {faqs.map(([q, a], i) => (
              <details key={q} open={i === 0}>
                <summary>
                  {q}
                  <i />
                </summary>
                <p>{a}</p>
              </details>
            ))}
            {rules.length > 0 && (
              <details>
                <summary>
                  {c.faq.rulesTitle}
                  <i />
                </summary>
                <ul>
                  {rules.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        </div>
      </section>

      {/* Contact */}
      <section className="section" id="contact" style={{ paddingTop: "1.5rem" }}>
        <div className="wrap">
          <div className="contact">
            <div className="contact__info" data-av-reveal>
              <h2 className="contact__title">
                {c.contact.title} <em>{c.contact.titleEm}</em>
              </h2>
              <p className="contact__lead">{c.contact.lead}</p>
              <ul className="cinfo">
                {whatsapp && (
                  <li>
                    <a href={waLink(whatsapp)} target="_blank" rel="noopener">
                      <i>
                        <Icon id="i-wa" />
                      </i>
                      <span>
                        <small>{c.contact.whatsapp}</small>
                        <b>{waLabel(whatsapp, contact.phones)}</b>
                      </span>
                    </a>
                  </li>
                )}
                {callPhone && (
                  <li>
                    <a href={`tel:${callPhone.replace(/[^\d+]/g, "")}`}>
                      <i>
                        <Icon id="i-phone" />
                      </i>
                      <span>
                        <small>{c.contact.call}</small>
                        <b>{callPhone}</b>
                      </span>
                    </a>
                  </li>
                )}
                {contact.email && (
                  <li>
                    <a href={`mailto:${contact.email}`}>
                      <i>
                        <Icon id="i-mail" />
                      </i>
                      <span>
                        <small>{c.contact.email}</small>
                        <b>{contact.email}</b>
                      </span>
                    </a>
                  </li>
                )}
                <li>
                  <a href={settings.property.google_maps_url || `https://maps.google.com/?q=${mapQuery}`} target="_blank" rel="noopener">
                    <i>
                      <Icon id="i-pin" />
                    </i>
                    <span>
                      <small>{c.contact.reach}</small>
                      <b>{address}</b>
                    </span>
                  </a>
                </li>
                <li>
                  <div>
                    <i>
                      <Icon id="i-clock" />
                    </i>
                    <span>
                      <small>{c.contact.times}</small>
                      <b>
                        {checkIn} / {checkOut}
                      </b>
                    </span>
                  </div>
                </li>
              </ul>
              <Image className="contact__mark" src="/images/brand/monogram-av.webp" alt="" width={160} height={160} aria-hidden="true" />
            </div>
            <EnquiryForm copy={c.contact} rooms={rooms.map((r) => ({ slug: r.slug, label: `${pick(r, "name", locale)} (${fill(c.stays.guests, { n: r.max_occupancy })})` }))} whatsapp={whatsapp} errorText={c.bk.error} />
          </div>
          <div className="map" data-av-reveal>
            <iframe title={c.contact.map} loading="lazy" referrerPolicy="no-referrer-when-downgrade" src={`https://maps.google.com/maps?q=${mapQuery}%20Homestay&t=m&z=15&output=embed&iwloc=near`} />
          </div>
        </div>
      </section>
    </>
  );
}
