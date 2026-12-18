import { collections } from "@/lib/collections";
import { getDictionary, isLocale, localePath } from "@/lib/i18n";
import { alternates, breadcrumbJsonLd, JsonLd } from "@/server/seo";
import { listPublishedArticles } from "@/server/services/content";
import { notFound } from "next/navigation";
import Link from "next/link";
import { PageHero, Container } from "./Section";
import { ArticleCard } from "./ArticleCard";
type Props = { params: Promise<{ lang: string }> };
type Key = keyof typeof collections;
export async function collectionMeta({ params }: Props, key: Key) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const c = collections[key],
    title = c[lang],
    description = c.description[lang];
  return {
    title,
    description,
    alternates: alternates(lang, "/" + key),
    openGraph: { title, description },
  };
}
export async function collectionPage({ params }: Props, key: Key) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const c = collections[key],
    d = getDictionary(lang),
    items = await listPublishedArticles({ category: c.category, limit: 500 });
  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd(lang, [
          { name: d.common.home, path: "/" },
          { name: c[lang], path: "/" + key },
        ])}
      />
      <PageHero
        eyebrow={d.meta.siteName}
        title={c[lang]}
        intro={c.description[lang]}
        image={
          {
            "pilgrimage-guides": "/images/nearby/temple-dawn.png",
            "travel-guides": "/images/nearby/papanasam.jpg",
            destinations: "/images/nearby/kazhugumalai.jpg",
          }[key]
        }
      />
      <Container className="py-16">
        <nav className="mb-12 flex flex-wrap gap-x-8 gap-y-4 border-b border-mist pb-6 text-sm font-semibold text-forest">
          {[
            ["/", d.common.home],
            ["/temples", d.nav.temples],
            ["/festivals", d.nav.festivals],
            ["/journey-planner", d.nav.planner],
            ["/journal", d.nav.journal],
          ].map(([href, label]) => (
            <Link
              className="link-underline"
              key={href}
              href={localePath(lang, href)}
            >
              {label}
            </Link>
          ))}
        </nav>
        <h2 className="sr-only">{lang === "ta" ? "கட்டுரைகள்" : "Articles"}</h2>
        <div className="grid gap-10 md:grid-cols-3">
          {items.length ? (
            items.map((a) => (
              <ArticleCard key={a.id} a={a} locale={lang} dict={d} />
            ))
          ) : (
            <section className="max-w-2xl border-l-2 border-gold pl-6 md:col-span-3">
              <h2 className="display-md">
                {lang === "ta"
                  ? "உங்கள் பயணத்தைத் திட்டமிடுங்கள்"
                  : "Start planning your visit"}
              </h2>
              <p className="my-5 text-stone">
                {lang === "ta"
                  ? "புதிய வழிகாட்டிகள் மதிப்பாய்வில் உள்ளன. கோயில்களைத் தேர்ந்தெடுத்து உங்கள் பயணத்தைத் திட்டமிடுங்கள்."
                  : "New guides are under review. Use the journey planner to select temples and arrange your stops."}
              </p>
              <Link
                className="btn btn-forest"
                href={localePath(lang, "/journey-planner")}
              >
                {d.nav.planner} →
              </Link>
            </section>
          )}
        </div>
      </Container>
    </>
  );
}
