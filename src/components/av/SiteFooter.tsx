import { waLabel } from "@/lib/whatsapp-request";
import Image from "next/image";
import Link from "next/link";
import type { Locale } from "@/lib/i18n";
import { localePath } from "@/lib/i18n";
import type { Settings } from "@/server/services/settings";
import { Icon } from "./Icons";
import { avCopy, fill, waLink } from "./copy";

const GOOGLE_PROFILE = (placeId: string | null | undefined) =>
  placeId ? `https://www.google.com/maps/place/?q=place_id:${placeId}` : "https://maps.google.com/?q=Ananta+Vihara+Thirukolur";

export function SiteFooter({ locale, settings }: { locale: Locale; settings: Settings }) {
  const c = avCopy(locale, settings.site_copy).footer;
  const p = (path: string) => localePath(locale, path);
  const contact = settings.contact;
  const phone = contact.phones[1] ?? contact.phones[0] ?? "";
  const whatsapp = contact.whatsapp ?? contact.phones[0] ?? "";
  const social: Record<string, string | undefined> = settings.social;
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="footer__top">
          <div>
            <Image className="footer__logo" src="/images/brand/logo-eclass.webp" alt="Ananta Vihara" width={496} height={267} />
            <p className="footer__tag">{c.tag}</p>
            <div className="social">
              {social.facebook && (
                <a href={social.facebook} target="_blank" rel="noopener" aria-label="Facebook">
                  <Icon id="i-fb" />
                </a>
              )}
              {social.instagram && (
                <a href={social.instagram} target="_blank" rel="noopener" aria-label="Instagram">
                  <Icon id="i-ig" />
                </a>
              )}
              <a href={GOOGLE_PROFILE(settings.property.google_place_id)} target="_blank" rel="noopener" aria-label="Google">
                <Icon id="i-g" />
              </a>
            </div>
          </div>
          <div>
            <h4>{c.explore}</h4>
            <ul>
              <li><Link href={p("/accommodation")}>{c.rooms}</Link></li>
              <li><Link href={p("/temples")}>{c.temples}</Link></li>
              <li><Link href={p("/festivals")}>{c.festivals}</Link></li>
              <li><Link href={p("/journal")}>{c.journal}</Link></li>
              <li><Link href={p("/journey-planner")}>{c.planner}</Link></li>
              <li><Link href={`${p("/")}#faq`}>{c.faq}</Link></li>
            </ul>
          </div>
          <div>
            <h4>{c.nearby}</h4>
            <ul>
              <li><Link href={`${p("/temples")}?circuit=nava_tirupati`}>{c.navaTirupati}</Link></li>
              <li><Link href={`${p("/temples")}?circuit=nava_kailayam`}>{c.navaKailasam}</Link></li>
              <li><Link href={p("/destinations")}>{c.destinations}</Link></li>
              <li><Link href={p("/pilgrimage-guides")}>{c.pilgrimage}</Link></li>
              <li><Link href={p("/travel-guides")}>{c.allGuides}</Link></li>
            </ul>
          </div>
          <div>
            <h4>{c.contact}</h4>
            <ul>
              {phone && <li><a href={`tel:${phone.replace(/[^\d+]/g, "")}`}>{phone.replace(/^\+91\s*/, "")}</a></li>}
              {whatsapp && <li><a href={waLink(whatsapp)} target="_blank" rel="noopener">{fill(c.whatsapp, { n: waLabel(whatsapp, contact.phones).replace(/^\+91\s*/, "") })}</a></li>}
              {contact.email && <li><a href={`mailto:${contact.email}`}>{contact.email}</a></li>}
              <li>{[settings.property.locality, settings.property.region, settings.property.postal_code].filter(Boolean).join(", ").replace(/, (\d{6})$/, " $1")}</li>
            </ul>
          </div>
        </div>
        <div className="footer__bottom">
          <span>© {new Date().getFullYear()} Ananta Vihara. {c.rights}</span>
          <span>
            <Link href={p("/policies/terms")}>{c.terms}</Link> · <Link href={p("/policies/privacy")}>{c.privacy}</Link> · <Link href={p("/policies/cancellation")}>{c.cancellation}</Link>
          </span>
        </div>
      </div>
    </footer>
  );
}
