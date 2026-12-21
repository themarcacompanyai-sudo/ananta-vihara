"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X, Phone, UserRound } from "lucide-react";
import { localePath, stripLocale, type Locale, type Dictionary } from "@/lib/i18n";

/**
 * Floating navigation: transparent over each page's opening scene, then a
 * glass bar once the visitor scrolls. On phones and tablets the menu opens
 * full screen.
 */
export function Header({ locale, dict, phone }: { locale: Locale; dict: Dictionary["nav"]; phone: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const bare = stripLocale(pathname);
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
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
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  const ta = locale === "ta";
  const links = [
    { href: "/", label: ta ? "முகப்பு" : "Home" },
    { href: "/temples", label: dict.temples },
    { href: "/festivals", label: dict.festivals },
    { href: "/pilgrimage-guides", label: ta ? "யாத்திரை" : "Pilgrimage" },
    { href: "/journal", label: ta ? dict.journal : "Journal" },
    { href: "/destinations", label: ta ? "சுற்றுலாத் தலங்கள்" : "Destinations" },
    { href: "/accommodation", label: dict.stay },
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
          <Image src="/images/brand/logo-ivory.png" alt="Ananta Vihara" width={496} height={267} loading="eager" sizes="150px" className="cine-logo" />
        </Link>

        <nav className="cine-nav" aria-label="Primary">
          {links.map((l) => (
            <Link key={l.href} href={localePath(locale, l.href)} aria-current={isActive(l.href) ? "page" : undefined}>
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="relative z-10 flex items-center gap-2.5 sm:gap-4">
          <Link
            href={localePath(other, bare)}
            onNavigate={switchLanguage}
            hrefLang={other}
            aria-label={dict.languageLabel}
            className="text-[0.82rem] font-semibold text-ivory/90 hover:text-gold-bright"
            prefetch={false}
          >
            {dict.language}
          </Link>
          <Link href={localePath(locale, "/account")} aria-label={dict.account} title={dict.account} className="hidden p-1 text-ivory/90 hover:text-gold-bright xl:block">
            <UserRound size={18} />
          </Link>
          <Link onClick={() => setOpen(false)} href={localePath(locale, "/book")} className="btn btn-gold cine-header-cta">
            {dict.book}
          </Link>
          <button
            type="button"
            className="p-2 text-ivory xl:hidden"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? dict.close : dict.menu}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <X size={26} /> : <Menu size={26} />}
          </button>
        </div>
      </div>

      <div id="mobile-nav" className="cine-menu" data-open={open} aria-hidden={!open} inert={!open}>
        <nav aria-label="Mobile">
          {links.map((l, i) => (
            <Link
              key={l.href}
              href={localePath(locale, l.href)}
              onClick={() => setOpen(false)}
              className="cine-menu-link"
              aria-current={isActive(l.href) ? "page" : undefined}
              style={{ transitionDelay: open ? `${80 + i * 45}ms` : "0ms" }}
            >
              <span aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="mt-10 flex flex-col gap-4 text-ivory/85">
          <Link href={localePath(locale, "/book")} onClick={() => setOpen(false)} className="btn btn-gold btn-lg w-full">
            {dict.book}
          </Link>
          <Link href={localePath(locale, "/account")} onClick={() => setOpen(false)} className="mt-2 inline-flex items-center gap-2">
            <UserRound size={16} className="text-gold-bright" /> {dict.account}
          </Link>
          <Link href={localePath(other, bare)} onNavigate={switchLanguage} hrefLang={other} className="font-semibold text-gold-bright">
            {dict.language}
          </Link>
          {phone && (
            <a href={`tel:${phone.replace(/\s/g, "")}`} className="inline-flex items-center gap-2">
              <Phone size={16} className="text-gold-bright" /> {phone}
            </a>
          )}
        </div>
      </div>
    </header>
  );
}
