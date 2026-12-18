"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X, Phone, UserRound } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  localePath,
  stripLocale,
  type Locale,
  type Dictionary,
} from "@/lib/i18n";

export function Header({
  locale,
  dict,
  phone,
}: {
  locale: Locale;
  dict: Dictionary["nav"];
  phone: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const bare = stripLocale(pathname);
  const overHero = bare === "/";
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

  const solid = scrolled || !overHero || open;
  const links = [
    { href: "/", label: locale === "ta" ? "முகப்பு" : "Home" },
    { href: "/temples", label: dict.temples },
    { href: "/festivals", label: dict.festivals },
    {
      href: "/pilgrimage-guides",
      label: locale === "ta" ? "யாத்திரை" : "Pilgrimage Guides",
    },
    { href: "/journal", label: dict.journal },
    {
      href: "/#experiences",
      label: locale === "ta" ? "அனுபவங்கள்" : "Experiences",
    },
    { href: "/#about", label: locale === "ta" ? "அறிமுகம்" : "About" },
    { href: "/accommodation", label: dict.stay },
  ];
  const other: Locale = locale === "en" ? "ta" : "en";

  function switchLanguage(event: { preventDefault: () => void }) {
    setOpen(false);
    if (!window.location.search && !window.location.hash) return;
    event.preventDefault();
    router.push(localePath(other, bare) + window.location.search + window.location.hash);
  }

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 transition-all duration-700 ease-[var(--ease-luxe)]",
        solid
          ? "bg-forest-deep/95 shadow-[0_1px_0_rgb(197_164_109/0.25)] backdrop-blur-md"
          : "border-b border-white/15 bg-gradient-to-b from-black/45 to-transparent",
      )}
    >
      <div
        className={cn(
          "mx-auto flex max-w-[1400px] items-center justify-between px-5 transition-all duration-700 md:px-10",
          solid ? "h-16" : "h-24",
        )}
      >
        <Link
          href={localePath(locale, "/")}
          className="relative z-10 flex items-center"
          onClick={() => setOpen(false)}
          aria-label="Ananta Vihara — home"
        >
          <Image
            src="/images/brand/logo-ivory.png"
            alt="Ananta Vihara"
            width={496}
            height={267}
            priority
            className={cn(
              "h-auto transition-all duration-700",
              solid ? "w-[92px]" : "w-[90px] sm:w-[142px]",
            )}
          />
        </Link>

        <nav
          className="hidden items-center gap-[1.35vw] xl:flex"
          aria-label="Primary"
        >
          {links.map((l) => {
            const active = bare === l.href || bare.startsWith(l.href + "/");
            return (
              <Link
                key={l.href}
                href={localePath(locale, l.href)}
                className={cn(
                  "link-underline text-[0.84rem] font-semibold tracking-normal text-ivory hover:text-ivory",
                  active && "text-gold",
                  locale === "ta" &&
                    "tracking-normal normal-case text-[0.76rem]",
                )}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>

        <div className="relative z-10 flex items-center gap-3">
          <Link
            href={localePath(other, bare)}
            onNavigate={switchLanguage}
            hrefLang={other}
            aria-label={dict.languageLabel}
            className="text-[0.8rem] text-ivory hover:text-gold"
            prefetch={false}
          >
            {dict.language}
          </Link>
          <Link
            href={localePath(locale, "/account")}
            aria-label={dict.account}
            title={dict.account}
            className="hidden p-1 text-ivory hover:text-gold xl:block"
          >
            <UserRound size={18} />
          </Link>
          <Link
            onClick={() => setOpen(false)}
            href={localePath(locale, "/book")}
            className="btn btn-ghost-light !min-h-10 !px-2 !text-[0.72rem] sm:!px-4"
          >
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
            {open ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </div>

      <div
        id="mobile-nav"
        className={cn(
          "absolute inset-x-0 top-full h-[calc(100dvh-4rem)] overflow-y-auto pb-12 bg-forest-deep px-6 pt-10 transition-[opacity,visibility] duration-500 xl:hidden",
          open ? "visible opacity-100" : "invisible opacity-0",
        )}
      >
        <nav className="flex flex-col gap-5" aria-label="Mobile">
          {links.map((l, i) => (
            <Link
              key={l.href}
              href={localePath(locale, l.href)}
              onClick={() => setOpen(false)}
              className="font-display text-3xl text-ivory transition-all duration-700"
              style={{
                transitionDelay: open ? `${80 + i * 50}ms` : "0ms",
                transform: open ? "none" : "translateY(12px)",
                opacity: open ? 1 : 0,
              }}
            >
              {l.label}
            </Link>
          ))}
          <div className="hairline my-4" />
          <Link
            href={localePath(locale, "/account")}
            onClick={() => setOpen(false)}
            className="text-ivory/80"
          >
            {dict.account}
          </Link>
          <Link
            href={localePath(other, bare)}
            onNavigate={switchLanguage}
            hrefLang={other}
            className="text-gold"
          >
            {dict.language}
          </Link>
          <a
            href={`tel:${phone.replace(/\s/g, "")}`}
            className="mt-2 inline-flex items-center gap-2 text-ivory/80"
          >
            <Phone size={16} /> {phone}
          </a>
        </nav>
      </div>
    </header>
  );
}
