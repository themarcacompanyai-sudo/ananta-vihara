import {sectionFor,collections} from "@/lib/collections";
import type { MetadataRoute } from "next";
import { localePath, LOCALES } from "@/lib/i18n";
import { absoluteUrl } from "@/server/seo";
import { listPublishedRooms } from "@/server/services/rooms";
import { listPublicTemples, listPublishedArticles, listUpcomingFestivals } from "@/server/services/content";

export const dynamic = "force-dynamic";

/** Only published, verified, non-demo content is listed. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [rooms, temples, festivals, articles] = await Promise.all([listPublishedRooms(), listPublicTemples(), listUpcomingFestivals(50000,"0001-01-01"), listPublishedArticles({ limit: 50000 })]);
  const entry = (path: string, opts: { lastModified?: Date; priority?: number; ta?: boolean } = {}): MetadataRoute.Sitemap[number] => ({
    url: absoluteUrl(localePath("en", path)),
    lastModified: opts.lastModified,
    priority: opts.priority,
    alternates: opts.ta === false ? undefined : { languages: Object.fromEntries(LOCALES.map((l) => [l, absoluteUrl(localePath(l, path))])) },
  });
  return [
    entry("/", { priority: 1 }),
    entry("/accommodation", { priority: 0.4 }),
    ...rooms.filter((r) => !r.is_demo).map((r) => entry(`/rooms/${r.slug}`, { priority: 0.4 })),
    entry("/temples", { priority: 0.8 }),
    ...temples.filter((t) => !t.is_demo).map((t) => entry(`/temples/${t.slug}`, { priority: 0.7 })),
    entry("/festivals", { priority: 0.7 }),
    ...festivals.filter((f) => !f.is_demo).map((f) => entry(`/festivals/${f.slug}`, { priority: 0.6 })),
    ...Object.keys(collections).map(k=>entry("/"+k)), entry("/journal", { priority: 0.7 }),
    ...articles.filter((a) => !a.is_demo).map((a) => entry(`/${sectionFor(a.category_slug)}/${a.slug}`, { ta:a.has_ta, lastModified: new Date(a.published_at), priority: 0.6 })),
    entry("/journey-planner", { priority: 0.6 }),
    entry("/contact", { priority: 0.5 }),
    ...["cancellation", "terms", "privacy"].map((p) => entry(`/policies/${p}`, { priority: 0.2 })),
  ];
}
