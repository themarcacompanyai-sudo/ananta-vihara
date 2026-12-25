import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, localePath } from "@/lib/i18n";
import { siteContext } from "@/server/site";
import { listPublicTemples } from "@/server/services/content";
import { alternates, breadcrumbJsonLd, JsonLd } from "@/server/seo";
import { avCopy, waLink } from "@/components/av/copy";
import { TempleGuide } from "@/components/av/TempleGuide";
import { buildGuide } from "@/components/av/temple-guide";
import { Icon } from "@/components/av/Icons";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/temples">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const { dict } = await siteContext(lang);
  return { title: dict.temples.title, description: dict.temples.intro, alternates: alternates(lang, "/temples") };
}

const CIRCUIT_PARAM: Record<string, string> = { nava_tirupati: "nava_tirupati", divya_desam: "nava_tirupati", nava_kailayam: "nava_kailayam" };

export default async function TemplesPage({ params, searchParams }: PageProps<"/[lang]/temples">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const sp = await searchParams;
  const { dict, settings } = await siteContext(lang);
  const temples = await listPublicTemples();
  const c = avCopy(lang, settings.site_copy);
  const guide = buildGuide(temples, lang, c.guide);
  const initial = typeof sp.circuit === "string" ? (CIRCUIT_PARAM[sp.circuit] ?? (sp.circuit === "other" || sp.circuit === "murugan" ? "other" : undefined)) : undefined;
  const whatsapp = settings.contact.whatsapp || settings.contact.phones[0] || "";
  const T = dict.temples;
  const ta = lang === "ta";

  return (
    <>
      <JsonLd data={breadcrumbJsonLd(lang, [{ name: dict.common.home, path: "/" }, { name: dict.nav.temples, path: "/temples" }])} />
      <section className="section guide tpage">
        <div className="wrap">
          <nav aria-label="Breadcrumb" className="crumbs">
            <Link href={localePath(lang, "/")}>{dict.common.home}</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{c.nav.temples}</span>
          </nav>
          {guide.length > 0 ? (
            <TempleGuide circuits={guide} copy={c.guide} planHref={waLink(whatsapp, c.guide.planMsg)} initial={initial} headingLevel={1} />
          ) : (
            <div className="heading">
              <span className="heading__eyebrow">{T.eyebrow}</span>
              <h1 className="heading__title">{T.title}</h1>
              <p className="heading__text">{T.none}</p>
            </div>
          )}
        </div>
      </section>

      <section className="section" style={{ paddingTop: "1.5rem" }}>
        <div className="wrap">
          <div className="heading" data-av-reveal>
            <span className="heading__eyebrow">{T.eyebrow}</span>
            <h2 className="heading__title">
              {ta ? "யாத்திரையைத்" : "Plan the"} <em>{ta ? "திட்டமிடுங்கள்" : "whole yatra"}</em>
            </h2>
            <p className="heading__text">{T.intro}</p>
          </div>
          <div className="tplan">
            <Link className="tile tile--mist" href={localePath(lang, "/journey-planner")} data-tilt data-av-reveal style={{ ["--i" as string]: 0 }}>
              <div className="tile__top">
                <span className="tile__icon">
                  <Icon id="i-car" />
                </span>
                <h3 className="tile__title">{dict.nav.planner}</h3>
              </div>
              <p className="tile__text tile__body">{ta ? "கோயில்களைத் தேர்ந்தெடுத்து, ஒரு நாளுக்கான வழியை உருவாக்குங்கள்." : "Pick the temples you want to see and build a route for the day."}</p>
            </Link>
            <Link className="tile tile--saffron" href={localePath(lang, "/festivals")} data-tilt data-av-reveal style={{ ["--i" as string]: 1 }}>
              <div className="tile__top">
                <span className="tile__icon">
                  <Icon id="i-fest" />
                </span>
                <h3 className="tile__title">{c.footer.festivals}</h3>
              </div>
              <p className="tile__text tile__body">{ta ? "திருவிழா நாட்களில் கூட்டமும் நேரமும் மாறும். முன்பே பாருங்கள்." : "Festival days change crowds and timings. Check the calendar before you go."}</p>
            </Link>
            <Link className="tile tile--navy" href={localePath(lang, "/pilgrimage-guides")} data-tilt data-av-reveal style={{ ["--i" as string]: 2 }}>
              <div className="tile__top">
                <span className="tile__icon">
                  <Icon id="i-temple" />
                </span>
                <h3 className="tile__title">{c.footer.pilgrimage}</h3>
              </div>
              <p className="tile__text tile__body">{ta ? "உடை, சடங்குகள், பயணக் குறிப்புகள் பற்றிய வழிகாட்டிகள்." : "Guides to dress code, rituals and getting around the circuits."}</p>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
