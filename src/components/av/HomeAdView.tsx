import "@/app/home-ad.css";
import Image from "next/image";
import type { Locale } from "@/lib/i18n";
import type { HomeAd } from "@/server/services/home-ads";

type Shown = Pick<HomeAd, "id" | "image_url" | "image_width" | "image_height" | "image_alt" | "title_en" | "title_ta" | "text_en" | "text_ta" | "button_en" | "button_ta" | "link_url" | "sponsored">;

/** One homepage ad: a picture on its own, or beside a heading, a few words and a button. */
export function HomeAdView({ ad, locale, preview = false }: { ad: Shown; locale: Locale; preview?: boolean }) {
  const ta = locale === "ta";
  const say = (en: string, tamil: string) => ({ text: (ta && tamil) || en, lang: ta && !tamil && en ? "en" : undefined });
  const title = say(ad.title_en, ad.title_ta);
  const text = say(ad.text_en, ad.text_ta);
  const button = say(ad.button_en, ad.button_ta);
  const words = Boolean(title.text || text.text);
  const away = /^https:/.test(ad.link_url ?? "");
  const link = ad.link_url ? { href: ad.link_url, ...(away && { target: "_blank", rel: ad.sponsored ? "noopener sponsored" : "noopener" }) } : null;
  const picture = <Image src={ad.image_url} alt={ad.image_alt} width={ad.image_width} height={ad.image_height} sizes={words ? "(min-width: 990px) 38rem, 92vw" : "(min-width: 1280px) 75rem, 92vw"} />;
  const more = button.text || (ta ? "மேலும் அறிய" : "Learn more");
  return (
    <article className={`had${words ? "" : " had--picture"}`} {...(preview ? {} : { "data-av-reveal": true })}>
      {ad.sponsored && <span className="had__tag">{ta ? "விளம்பரம்" : "Advertisement"}</span>}
      <div className="had__img">{link && !words ? <a {...link}>{picture}</a> : picture}</div>
      {words && (
        <div className="had__text">
          {title.text && <h2 lang={title.lang}>{title.text}</h2>}
          {text.text && <p lang={text.lang}>{text.text}</p>}
          {link ? <a className="btn btn--saffron" {...link} lang={button.lang}>{more}</a> : preview && button.text ? <span className="btn btn--saffron">{button.text}</span> : null}
        </div>
      )}
    </article>
  );
}
