"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Locale } from "@/lib/i18n";
import { localePath, stripLocale } from "@/lib/i18n";
import { Icon } from "./Icons";
import { fill, waLink } from "./copy";
import { useCopy } from "./CopyProvider";

export interface ChromeContact {
  whatsapp: string;
  whatsappLabel: string;
  phone: string;
  phoneLabel: string;
  checkIn: string;
  checkOut: string;
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const m = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(m.matches);
    update();
    m.addEventListener("change", update);
    return () => m.removeEventListener("change", update);
  }, []);
  return reduced;
}

export function Announce({ locale, contact }: { locale: Locale; contact: ChromeContact }) {
  const c = useCopy(locale);
  const reduced = useReducedMotion();
  const [active, setActive] = useState(0);
  const [leaving, setLeaving] = useState<number | null>(null);
  useEffect(() => {
    if (reduced) return;
    const id = setInterval(() => {
      setActive((i) => {
        setLeaving(i);
        return (i + 1) % c.announce.length;
      });
    }, 4500);
    return () => clearInterval(id);
  }, [reduced, c.announce.length]);
  const slides = [
    <>{c.announce[0]}</>,
    <>
      {c.announce[1].split("{whatsapp}")[0]}
      <a href={waLink(contact.whatsapp)} target="_blank" rel="noopener">
        {contact.whatsappLabel}
      </a>
    </>,
    <>{fill(c.announce[2], { checkIn: contact.checkIn, checkOut: contact.checkOut })}</>,
  ];
  return (
    <div className="announce" role="region" aria-label="Announcements">
      {slides.map((s, i) => (
        <p key={i} className={`announce__slide${i === active ? " is-active" : ""}${i === leaving && i !== active ? " is-leaving" : ""}`} aria-hidden={i !== active}>
          {s}
        </p>
      ))}
    </div>
  );
}

export function SiteHeader({ locale, contact }: { locale: Locale; contact: ChromeContact }) {
  const c = useCopy(locale);
  const pathname = usePathname() ?? `/${locale}`;
  const ref = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const other: Locale = locale === "en" ? "ta" : "en";
  // English addresses carry no /en in the browser, so the prefix is taken off and put on, never swapped.
  const switchHref = localePath(other, stripLocale(pathname));

  useEffect(() => {
    const h = ref.current;
    if (!h) return;
    let last = scrollY;
    const onScroll = () => {
      const y = scrollY;
      h.classList.toggle("is-scrolled", y > 10);
      if (!document.body.classList.contains("menu-open")) h.classList.toggle("is-hidden", y > last && y > 400);
      last = y;
    };
    addEventListener("scroll", onScroll, { passive: true });
    return () => removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.classList.toggle("menu-open", open);
    return () => document.body.classList.remove("menu-open");
  }, [open]);

  // Close the menu after navigating.
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    setOpen(false);
  }

  const home = localePath(locale, "/");
  const links = [
    { href: localePath(locale, "/accommodation"), label: c.nav.rooms },
    { href: localePath(locale, "/temples"), label: c.nav.temples },
    { href: localePath(locale, "/journey-planner"), label: c.nav.planner },
    { href: localePath(locale, "/festivals"), label: c.nav.festivals },
    { href: localePath(locale, "/journal"), label: c.nav.journal },
    { href: localePath(locale, "/destinations"), label: c.nav.nearby },
    { href: `${home}#faq`, label: c.nav.faq },
    { href: localePath(locale, "/contact"), label: c.nav.contact },
  ];

  return (
    <header className="header" ref={ref} data-header>
      <div className="wrap header__inner">
        <Link href={home} className="header__logo" aria-label={c.nav.home}>
          <Image src="/images/brand/logo-eclass.webp" alt="Ananta Vihara, Thirukolur Temple Stay" width={496} height={267} priority />
        </Link>
        <nav className="nav" id="site-nav" aria-label="Main" data-nav>
          {links.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)} aria-current={pathname === l.href ? "page" : undefined}>
              {l.label}
            </Link>
          ))}
          <Link href={switchHref} lang={other} className="nav__lang" aria-label={c.nav.languageLabel} onClick={() => setOpen(false)}>
            {c.nav.language}
          </Link>
        </nav>
        <div className="header__cta">
          <a className="header__phone" href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`}>
            <Icon id="i-phone" size={18} />
            {contact.phoneLabel}
          </a>
          <span className="book-pair">
            <a className="wa-dot" href={waLink(contact.whatsapp)} target="_blank" rel="noopener" aria-label={c.nav.whatsapp}>
              <Icon id="i-wa" />
            </a>
            <button className="btn btn--saffron btn--sm" type="button" data-book="">
              {c.nav.book}
            </button>
          </span>
          <button className="burger" type="button" aria-controls="site-nav" aria-label={open ? c.nav.closeMenu : c.nav.openMenu} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            <span />
          </button>
        </div>
      </div>
    </header>
  );
}

export function MobileBar({ locale, contact }: { locale: Locale; contact: ChromeContact }) {
  const c = useCopy(locale);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onScroll = () => ref.current?.classList.toggle("is-visible", scrollY > 600);
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    return () => removeEventListener("scroll", onScroll);
  }, []);
  return (
    <div className="mbar" ref={ref} data-mbar>
      <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`}>
        <Icon id="i-phone" />
        {c.mbar.call}
      </a>
      <a href={waLink(contact.whatsapp)} target="_blank" rel="noopener">
        <Icon id="i-wa" />
        {c.mbar.whatsapp}
      </a>
      <button className="primary" type="button" data-book="">
        {c.mbar.book}
      </button>
    </div>
  );
}
