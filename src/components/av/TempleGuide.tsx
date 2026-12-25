"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Icon } from "./Icons";
import type { GuideCircuit } from "./temple-guide";

export interface TempleGuideCopy {
  eyebrow: string;
  title: string;
  titleEm: string;
  ring: string;
  sealSmall: string;
  tabsLabel: string;
  here: string;
  foot: string;
  plan: string;
  open: string;
}

const FLOATERS = ["/images/temples/temple-festival.webp", "/images/temples/thirupuliyangudi.webp", "/images/temples/nava-kailayam.webp", "/images/temples/nava-kailasam.webp"];

/** The saffron temple guide card from the approved design: circuit tabs and a card per temple. */
export function TempleGuide({
  circuits,
  copy,
  planHref,
  initial,
  headingLevel = 2,
  floaters = true,
  currentSlug,
}: {
  circuits: GuideCircuit[];
  copy: TempleGuideCopy;
  planHref: string;
  initial?: string;
  headingLevel?: 1 | 2;
  floaters?: boolean;
  currentSlug?: string;
}) {
  const [key, setKey] = useState(() => (circuits.some((c) => c.key === initial) ? initial! : (circuits[0]?.key ?? "")));
  const current = circuits.find((c) => c.key === key) ?? circuits[0];
  const total = circuits.filter((c) => c.key !== "other").reduce((n, c) => n + c.items.length, 0);
  const Title = headingLevel === 1 ? "h1" : "h2";
  if (!current) return null;

  return (
    <div className="guide__card is-in" data-observe>
      {floaters && (
        <div className="floaters" aria-hidden="true">
          {FLOATERS.map((src, i) => (
            <div key={src} className={`float float--${i + 1}`}>
              <Image src={src} alt="" width={130} height={130} sizes="130px" />
            </div>
          ))}
        </div>
      )}
      <div className="guide__intro">
        <div className="seal" aria-hidden="true">
          <svg className="seal__ring" viewBox="0 0 120 120">
            <defs>
              <path id="av-ring2" d="M60,60 m-47,0 a47,47 0 1,1 94,0 a47,47 0 1,1 -94,0" />
            </defs>
            <text>
              <textPath href="#av-ring2" textLength="292" lengthAdjust="spacing">
                {copy.ring}
              </textPath>
            </text>
          </svg>
          <span className="seal__num">
            {total || current.items.length}
            <small>{copy.sealSmall}</small>
          </span>
        </div>
        <div>
          <p className="guide__eyebrow">{copy.eyebrow}</p>
          <Title className="guide__title">
            {copy.title} <em>{copy.titleEm}</em>
          </Title>
          <p className="guide__text">{current.text}</p>
        </div>
      </div>
      {circuits.length > 1 && (
        <div className="gtabs" role="tablist" aria-label={copy.tabsLabel}>
          {circuits.map((c) => (
            <button key={c.key} className="gtab" type="button" role="tab" aria-selected={c.key === current.key} onClick={() => setKey(c.key)}>
              {c.label}
            </button>
          ))}
        </div>
      )}
      <ol className="temples" key={current.key}>
        {current.items.map((t, i) => (
          <li key={t.slug} className={`temple${t.home ? " temple--home" : ""}${t.slug === currentSlug ? " temple--current" : ""}`} aria-current={t.slug === currentSlug ? "page" : undefined} style={{ ["--i" as string]: i }}>
            {t.home && <span className="temple__here">{copy.here}</span>}
            <span className="temple__num">{i + 1}</span>
            <Link className="temple__name temple__link" href={t.href} aria-label={copy.open.replace("{name}", t.name)}>
              {t.name}
            </Link>
            <span className="temple__place">{t.place}</span>
            <span className="temple__meta">
              {t.graha && <span>{t.graha}</span>}
              {t.dist && <span className="dist">{t.dist}</span>}
            </span>
            {(t.am || t.pm) && (
              <span className="temple__times">
                {t.am && <span>☀ {t.am}</span>}
                {t.pm && <span>☾ {t.pm}</span>}
              </span>
            )}
          </li>
        ))}
      </ol>
      <div className="guide__foot">
        <p>{copy.foot}</p>
        <a className="btn" href={planHref} target="_blank" rel="noopener">
          <Icon id="i-wa" />
          {copy.plan}
        </a>
      </div>
    </div>
  );
}
