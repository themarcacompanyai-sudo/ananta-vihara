import Image from "next/image";
import type { Locale } from "@/lib/i18n";
import { Gopuram } from "./Gopuram";
import { TEMPLE_POINTS } from "./temple-points";
import { largeTemplePhoto, TEMPLE_PHOTOS } from "./temple-photos";

const WORDS = {
  en: { eyebrow: "Know the temple", title: "Five things about", photo: "Photo", sources: "Sources" },
  ta: { eyebrow: "கோயிலை அறிவோம்", title: "ஐந்து சிறப்புகள்:", photo: "புகைப்படம்", sources: "ஆதாரங்கள்" },
};

/** The saffron box with the temple's photograph and five points about it. A cover photo from the admin comes first. */
export function TemplePoints({ slug, name, cover, locale }: { slug: string; name: string; cover: string | null; locale: Locale }) {
  const facts = TEMPLE_POINTS[slug];
  if (!facts) return null;
  const w = WORDS[locale];
  const photo = cover ?? largeTemplePhoto(slug);
  const credit = cover ? undefined : TEMPLE_PHOTOS[slug];
  return (
    <section className="section tpoints" aria-labelledby="temple-points">
      <div className="wrap">
        <div className="guide__card tpoints__card" data-av-reveal>
          <figure className="tpoints__photo">
            {photo ? <Image src={photo} alt={name} width={1000} height={1000} sizes="(min-width: 990px) 460px, 90vw" /> : <Gopuram />}
            {credit && (
              <figcaption>
                {w.photo}:{" "}
                <a href={credit.source} target="_blank" rel="noopener">
                  {credit.by}
                </a>
                ,{" "}
                <a href={credit.licenceUrl} target="_blank" rel="noopener license">
                  {credit.licence}
                </a>
              </figcaption>
            )}
          </figure>
          <div className="tpoints__body">
            <p className="guide__eyebrow">{w.eyebrow}</p>
            <h2 id="temple-points">
              {w.title} {name}
            </h2>
            <ol>
              {facts[locale].map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ol>
            <p className="tpoints__src">
              {w.sources}:{" "}
              {facts.sources.map((s, i) => (
                <span key={s.url}>
                  {i > 0 && ", "}
                  <a href={s.url} target="_blank" rel="noopener">
                    {s.title}
                  </a>
                </span>
              ))}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
