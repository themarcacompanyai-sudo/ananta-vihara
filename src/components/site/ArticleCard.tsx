import {sectionFor} from "@/lib/collections";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { formatDate } from "@/lib/dates";
import { pick, localePath, t, type Dictionary, type Locale } from "@/lib/i18n";
import type { ArticleCard as Card } from "@/server/services/content";
import { DemoBadge } from "./Section";

export function ArticleCard({ a, locale, dict, large = false }: { a: Card; locale: Locale; dict: Dictionary; large?: boolean }) {
  const href = localePath(locale, `/${sectionFor(a.category_slug)}/${a.slug}`);
  const published = new Date(a.published_at).toISOString().slice(0, 10);
  return (
    <article className="group flex h-full flex-col">
      <Link aria-label={pick(a,"title",locale)} href={href} className={`relative block overflow-hidden bg-cream ${large ? "aspect-[16/10]" : "aspect-[4/3]"}`}>
        {!a.cover_image_url && <Image src="/images/nearby/temple-dawn.png" alt="" fill sizes="50vw" className="object-cover object-right"/>}
        {a.cover_image_url && <Image src={a.cover_image_url} alt={pick(a, "cover_alt", locale)} fill sizes="(min-width:1024px) 33vw, 100vw" className="object-cover photo-grade transition-transform duration-[1.6s] ease-[var(--ease-luxe)] group-hover:scale-105" />}
      </Link>
      <div className="flex flex-1 flex-col pt-6">
        <div className="flex flex-wrap items-center gap-3 text-[0.72rem] tracking-[0.16em] text-gold uppercase">
          {a.category_en && <span>{locale === "ta" && a.category_ta ? a.category_ta : a.category_en}</span>}
          {a.is_demo && <DemoBadge label={dict.common.demo} />}
        </div>
        <h3 className={`mt-3 font-display leading-tight ${large ? "text-4xl" : "text-[1.7rem]"}`}>
          <Link href={href} className="link-underline">{pick(a, "title", locale)}</Link>
        </h3>
        <p className="mt-3 line-clamp-3 text-[0.95rem] leading-relaxed text-stone">{pick(a, "excerpt", locale)}</p>
        <div className="mt-auto flex items-center justify-between pt-6 text-xs text-stone">
          <span>{formatDate(published, locale)} · {t(dict.journal.minutes, { n: a.reading_minutes })}</span>
          <Link href={href} className="inline-flex items-center gap-1 font-semibold tracking-[0.14em] text-forest uppercase">{dict.journal.read}<ArrowUpRight size={14} /></Link>
        </div>
      </div>
    </article>
  );
}
