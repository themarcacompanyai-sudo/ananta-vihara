import Link from "next/link";
import Image from "next/image";
import { Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { FacebookIcon, InstagramIcon } from "./BrandIcons";
import { localePath, type Dictionary, type Locale } from "@/lib/i18n";
import type { Settings } from "@/server/services/settings";
import { Reveal } from "./Reveal";

export function Footer({ locale, dict, settings }: { locale: Locale; dict: Dictionary; settings: Settings }) {
  const p = settings.property;
  const c = settings.contact;
  const year = new Date().getFullYear();
  const ta = locale === "ta";
  const explore = [
    ["/temples", dict.nav.temples],
    ["/festivals", dict.nav.festivals],
    ["/pilgrimage-guides", ta ? "யாத்திரை" : "Pilgrimage"],
    ["/destinations", ta ? "சுற்றுலாத் தலங்கள்" : "Destinations"],
    ["/journey-planner", dict.nav.planner],
    ["/journal", dict.nav.journal],
    ["/accommodation", dict.nav.stay],
    ["/account", dict.nav.account],
    ["/contact", dict.nav.contact],
  ] as const;
  const policies = [
    ["/policies/cancellation", dict.footer.cancellation],
    ["/policies/terms", dict.footer.terms],
    ["/policies/privacy", dict.footer.privacy],
  ] as const;

  return (
    <footer className="cine-footer scene">
      <div className="relative mx-auto max-w-[1400px] px-6 pt-24 pb-[clamp(6rem,13vw,12rem)] md:px-10">
        <Reveal className="grid gap-14 md:grid-cols-12">
          <div className="md:col-span-4">
            <Image src="/images/brand/logo-ivory.png" alt="Ananta Vihara" width={496} height={267} sizes="180px" className="w-[170px]" />
            <p className="mt-7 font-display text-[1.75rem] leading-tight text-gold-bright">{dict.footer.tagline}</p>
            <address className="mt-6 text-sm leading-relaxed not-italic">
              <span className="flex gap-2">
                <MapPin size={16} className="mt-0.5 shrink-0 text-gold-bright" aria-hidden />
                {p.address_line}, {p.locality}, {p.region} {p.postal_code}
              </span>
            </address>
            <Link href={localePath(locale, "/book")} className="btn btn-gold mt-8">
              {dict.nav.book}
            </Link>
          </div>
          <div className="md:col-span-3 lg:col-span-2">
            <p className="eyebrow mb-5">{dict.footer.explore}</p>
            <ul className="space-y-3 text-sm">
              {explore.map(([href, label]) => (
                <li key={href}>
                  <Link className="link-underline hover:text-ivory" href={localePath(locale, href)}>
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="md:col-span-3">
            <p className="eyebrow mb-5">{dict.nav.contact}</p>
            <ul className="space-y-3 text-sm">
              {c.phones.map((ph) => (
                <li key={ph}>
                  <a className="flex items-center gap-2 hover:text-ivory" href={`tel:${ph.replace(/\s/g, "")}`}>
                    <Phone size={14} className="text-gold-bright" aria-hidden />
                    {ph}
                  </a>
                </li>
              ))}
              <li>
                <a className="flex items-center gap-2 hover:text-ivory" href={c.whatsapp_url} target="_blank" rel="noopener noreferrer">
                  <MessageCircle size={14} className="text-gold-bright" aria-hidden />
                  WhatsApp
                </a>
              </li>
              <li>
                <a className="flex items-center gap-2 break-all hover:text-ivory" href={`mailto:${c.email}`}>
                  <Mail size={14} className="shrink-0 text-gold-bright" aria-hidden />
                  {c.email}
                </a>
              </li>
            </ul>
          </div>
          <div className="md:col-span-2 lg:col-span-3">
            <p className="eyebrow mb-5">{dict.footer.policies}</p>
            <ul className="space-y-3 text-sm">
              {policies.map(([href, label]) => (
                <li key={href}>
                  <Link className="link-underline hover:text-ivory" href={localePath(locale, href)}>
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
            <p className="eyebrow mt-8 mb-4">{dict.footer.follow}</p>
            <div className="flex gap-4">
              {settings.social.instagram && (
                <a href={settings.social.instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="hover:text-gold-bright">
                  <InstagramIcon />
                </a>
              )}
              {settings.social.facebook && (
                <a href={settings.social.facebook} target="_blank" rel="noopener noreferrer" aria-label="Facebook" className="hover:text-gold-bright">
                  <FacebookIcon />
                </a>
              )}
            </div>
          </div>
        </Reveal>
        <div className="hairline mt-20 opacity-60" />
        <div className="mt-8 flex flex-col items-center justify-between gap-4 text-xs text-ivory/65 md:flex-row">
          <p>
            © {year} Ananta Vihara. {dict.footer.rights}
          </p>
          <div className="flex gap-5">
            <Link href={localePath("en", "/")} hrefLang="en" className={locale === "en" ? "text-gold-bright" : "hover:text-ivory"}>
              English
            </Link>
            <Link href={localePath("ta", "/")} hrefLang="ta" className={locale === "ta" ? "text-gold-bright" : "hover:text-ivory"}>
              தமிழ்
            </Link>
          </div>
        </div>
      </div>
      <p aria-hidden="true" className="cine-footer-mark">
        Ananta Vihara
      </p>
    </footer>
  );
}
