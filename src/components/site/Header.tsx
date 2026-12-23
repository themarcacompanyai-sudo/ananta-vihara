"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronDown, Menu, X, Phone, UserRound } from "lucide-react";
import { localePath, stripLocale, type Locale, type Dictionary } from "@/lib/i18n";
import { setSmoothScroll } from "@/components/cinematic/MotionDirector";

type NavLink = { href: string; label: string; children?: Array<{ href: string; label: string }> };

/**
 * Minimal premium navigation: transparent at the top of the page, a white bar
 * with a fine border once the visitor scrolls. Temples and Pilgrimage open
 * small dropdowns (hover or keyboard focus). Below 1280px the menu opens full
 * screen.
 */
export function Header({ locale, dict, phone }: { locale: Locale; dict: Dictionary["nav"]; phone: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const bare = stripLocale(pathname);
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const resize = () => {
      if (window.innerWidth >= 1280) setOpen(false);
    };
    window.addEventListener("keydown", close);
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("keydown", close);
      window.removeEventListener("resize", resize);
    };
  }, []);
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    setSmoothScroll(false);
    return () => {
      document.body.style.overflow = previous;
      setSmoothScroll(true);
    };
  }, [open]);

  const ta = locale === "ta";
  const links: NavLink[] = [
    { href: "/", label: ta ? "முகப்பு" : "Home" },
    {
      href: "/temples",
      label: dict.temples,
      children: [
        { href: "/temples", label: ta ? "அனைத்துக் கோயில்கள்" : "All temples" },
        { href: "/temples?circuit=nava_tirupati", label: ta ? "நவ திருப்பதி" : "Nava Tirupati" },
        { href: "/temples?circuit=nava_kailayam", label: ta ? "நவ கைலாயம்" : "Nava Kailasam" },
        { href: "/journal?category=temple-guides", label: ta ? "கோயில் வழிகாட்டிகள்" : "Temple guides" },
      ],
    },
    { href: "/festivals", label: dict.festivals },
    {
      href: "/pilgrimage-guides",
      label: ta ? "யாத்திரை" : "Pilgrimage",
      children: [
        { href: "/pilgrimage-guides", label: ta ? "யாத்திரை வழிகள்" : "Pilgrimage routes" },
        { href: "/journey-planner", label: dict.planner },
        { href: "/travel-guides", label: ta ? "பயண வழிகாட்டிகள்" : "Travel guides" },
      ],
    },
    { href: "/destinations", label: ta ? "அருகிலுள்ள தலங்கள்" : "Nearby" },
    { href: "/journal", label: ta ? dict.journal : "Journal" },
    { href: "/accommodation", label: dict.stay },
    { href: "/contact", label: dict.contact },
  ];
  const isActive = (href: string) => (href === "/" ? bare === "/" : bare === href || bare.startsWith(href + "/"));
  const other: Locale = locale === "en" ? "ta" : "en";

  function switchLanguage(event: { preventDefault: () => void }) {
    setOpen(false);
    if (!window.location.search && !window.location.hash) return;
    event.preventDefault();
    router.push(localePath(other, bare) + window.location.search + window.location.hash);
  }

  return (
    <header className="cine-header" data-state={scrolled || open ? "solid" : "top"} data-open={open}>
      <div className="cine-header-bar">
        <Link href={localePath(locale, "/")} className="relative z-10 flex shrink-0 items-center" onClick={() => setOpen(false)} aria-label="Ananta Vihara — home">
          <Image src="/images/brand/logo-slate.png" alt="Ananta Vihara" width={496} height={267} loading="eager" sizes="140px" className="cine-logo" />
        </Link>

        <nav className="cine-nav" aria-label="Primary">
          {links.map((l) =>
            l.children ? (
              <div key={l.href} className="cine-nav-item">
                <Link href={localePath(locale, l.href)} aria-current={isActive(l.href) ? "page" : undefined}>
                  {l.label}
                  <ChevronDown size={13} aria-hidden="true" />
                </Link>
                <div className="cine-dropdown">
                  {l.children.map((c) => (
                    <Link key={c.href} href={localePath(locale, c.href)}>
                      {c.label}
                    </Link>
                  ))}
                </div>
              </div>
            ) : (
              <Link key={l.href} href={localePath(locale, l.href)} aria-current={isActive(l.href) ? "page" : undefined}>
                {l.label}
              </Link>
            ),
          )}
        </nav>

        <div className="cine-header-tools relative z-10 flex items-center gap-2.5 sm:gap-4">
          <Link
            href={localePath(other, bare)}
            onNavigate={switchLanguage}
            hrefLang={other}
            aria-label={dict.languageLabel}
            className="text-[0.84rem] font-bold"
            prefetch={false}
          >
            {dict.language}
          </Link>
          <Link href={localePath(locale, "/account")} aria-label={dict.account} title={dict.account} className="hidden p-1 xl:block">
            <UserRound size={18} />
          </Link>
          <Link onClick={() => setOpen(false)} href={localePath(locale, "/book")} className="btn btn-gold cine-header-cta">
            {dict.book}
          </Link>
          <button
            type="button"
            className="p-2 xl:hidden"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? dict.close : dict.menu}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <X size={26} /> : <Menu size={26} />}
          </button>
        </div>
      </div>

      <div id="mobile-nav" className="cine-menu" data-open={open} aria-hidden={!open} inert={!open} data-lenis-prevent>
        <nav aria-label="Mobile" className="relative">
          {links.map((l, i) => (
            <div key={l.href}>
              <Link
                href={localePath(locale, l.href)}
                onClick={() => setOpen(false)}
                className="cine-menu-link"
                aria-current={isActive(l.href) ? "page" : undefined}
                style={{ transitionDelay: open ? `${70 + i * 40}ms` : "0ms" }}
              >
                <span aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                {l.label}
              </Link>
              {l.children && (
                <div className="flex flex-wrap gap-x-5 gap-y-1 py-2 pl-9 text-sm text-stone">
                  {l.children.slice(1).map((c) => (
                    <Link key={c.href} href={localePath(locale, c.href)} onClick={() => setOpen(false)} className="py-1 hover:text-forest">
                      {c.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          ))}
        </nav>
        <div className="relative mt-10 flex flex-col gap-4 text-charcoal">
          <Link href={localePath(locale, "/book")} onClick={() => setOpen(false)} className="btn btn-gold btn-lg w-full">
            {dict.book}
          </Link>
          <Link href={localePath(locale, "/account")} onClick={() => setOpen(false)} className="mt-2 inline-flex items-center gap-2">
            <UserRound size={16} className="text-gold-deep" /> {dict.account}
          </Link>
          <Link href={localePath(other, bare)} onNavigate={switchLanguage} hrefLang={other} className="font-bold text-forest">
            {dict.language}
          </Link>
          {phone && (
            <a href={`tel:${phone.replace(/\s/g, "")}`} className="inline-flex items-center gap-2">
              <Phone size={16} className="text-gold-deep" /> {phone}
            </a>
          )}
        </div>
      </div>
    </header>
  );
}
