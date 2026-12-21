import { sectionFor } from "@/lib/collections";
import { formatDate } from "@/lib/dates";
import { pick, localePath, t, type Dictionary, type Locale } from "@/lib/i18n";
import type { ArticleCard as Card } from "@/server/services/content";
import { CinematicCard } from "@/components/cinematic/CinematicCard";
import { DemoBadge } from "./Section";

/**
 * A journal article as a photographic card. Articles without a cover show
 * the brand atmosphere rather than a stand-in photograph of somewhere else.
 */
export function ArticleCard({
  a,
  locale,
  dict,
  large = false,
  surface = "dark",
}: {
  a: Card;
  locale: Locale;
  dict: Dictionary;
  large?: boolean;
  surface?: "dark" | "paper";
}) {
  const href = localePath(locale, `/${sectionFor(a.category_slug)}/${a.slug}`);
  const published = new Date(a.published_at).toISOString().slice(0, 10);
  const category = a.category_en ? (locale === "ta" && a.category_ta ? a.category_ta : a.category_en) : null;
  return (
    <CinematicCard
      href={href}
      title={pick(a, "title", locale)}
      eyebrow={category}
      summary={<p className="line-clamp-3">{pick(a, "excerpt", locale)}</p>}
      meta={`${formatDate(published, locale)} · ${t(dict.journal.minutes, { n: a.reading_minutes })}`}
      cta={dict.journal.read}
      image={a.cover_image_url ? { src: a.cover_image_url, alt: pick(a, "cover_alt", locale) } : null}
      aspect={large ? "aspect-[16/10]" : "aspect-[4/3]"}
      sizes={large ? "(min-width:1024px) 60vw, 100vw" : "(min-width:1024px) 33vw, (min-width:768px) 50vw, 100vw"}
      surface={surface}
      badge={a.is_demo ? <DemoBadge label={dict.common.demo} /> : undefined}
      className="h-full"
    />
  );
}
