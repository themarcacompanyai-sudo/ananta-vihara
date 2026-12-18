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
  const explore = [

    ["/temples", dict.nav.temples],
    ["/festivals", dict.nav.festivals],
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
    <footer className="relative overflow-hidden bg-forest-deep text-ivory/80 grain">
      <div className="mx-auto max-w-[1400px] px-6 pt-24 pb-10 md:px-10">
        <Reveal className="grid gap-14 md:grid-cols-12">
          <div className="md:col-span-4">
            <Image src="/images/brand/logo-ivory.png" alt="Ananta Vihara" width={496} height={267} className="w-[160px]" />
            <p className="mt-6 font-display text-2xl text-gold">{dict.footer.tagline}</p>
            <address className="mt-6 not-italic text-sm leading-relaxed">
              <span className="flex gap-2"><MapPin size={16} className="mt-0.5 shrink-0 text-gold" />{p.address_line}, {p.locality}, {p.region} {p.postal_code}</span>
            </address>
          </div>
          <div className="md:col-span-2">
            <p className="eyebrow mb-5">{dict.footer.explore}</p>
            <ul className="space-y-3 text-sm">
              {explore.map(([href, label]) => (
                <li key={href}><Link className="link-underline hover:text-ivory" href={localePath(locale, href)}>{label}</Link></li>
              ))}
            </ul>
          </div>
          <div className="md:col-span-3">
            <p className="eyebrow mb-5">{dict.nav.contact}</p>
            <ul className="space-y-3 text-sm">
              {c.phones.map((ph) => (
                <li key={ph}><a className="flex items-center gap-2 hover:text-ivory" href={`tel:${ph.replace(/\s/g, "")}`}><Phone size={14} className="text-gold" />{ph}</a></li>
              ))}
              <li><a className="flex items-center gap-2 hover:text-ivory" href={c.whatsapp_url} target="_blank" rel="noopener noreferrer"><MessageCircle size={14} className="text-gold" />WhatsApp</a></li>
              <li><a className="flex items-center gap-2 break-all hover:text-ivory" href={`mailto:${c.email}`}><Mail size={14} className="shrink-0 text-gold" />{c.email}</a></li>
            </ul>
          </div>
          <div className="md:col-span-3">
            <p className="eyebrow mb-5">{dict.footer.policies}</p>
            <ul className="space-y-3 text-sm">
              {policies.map(([href, label]) => (
                <li key={href}><Link className="link-underline hover:text-ivory" href={localePath(locale, href)}>{label}</Link></li>
              ))}
            </ul>
            <p className="eyebrow mt-8 mb-4">{dict.footer.follow}</p>
            <div className="flex gap-4">
              {settings.social.instagram && <a href={settings.social.instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="hover:text-gold"><InstagramIcon /></a>}
              {settings.social.facebook && <a href={settings.social.facebook} target="_blank" rel="noopener noreferrer" aria-label="Facebook" className="hover:text-gold"><FacebookIcon /></a>}
            </div>
          </div>
        </Reveal>
        <div className="hairline mt-20 opacity-50" />
        <div className="mt-8 flex flex-col items-center justify-between gap-4 text-xs text-ivory/50 md:flex-row">
          <p>© {year} Ananta Vihara. {dict.footer.rights}</p>
          <div className="flex gap-5">
            <Link href={localePath("en", "/")} hrefLang="en" className={locale === "en" ? "text-gold" : "hover:text-ivory"}>English</Link>
            <Link href={localePath("ta", "/")} hrefLang="ta" className={locale === "ta" ? "text-gold" : "hover:text-ivory"}>தமிழ்</Link>
          </div>
        </div>
      </div>
      <p aria-hidden className="pointer-events-none absolute -bottom-6 left-1/2 -translate-x-1/2 wordmark text-[18vw] leading-none whitespace-nowrap text-ivory/[0.03] select-none">
        Ananta Vihara
      </p>
    </footer>
  );
}
