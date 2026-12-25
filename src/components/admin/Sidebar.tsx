"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { BarChart3, BedDouble, Bell, BookOpenCheck, CalendarDays, Clapperboard, CalendarHeart, CalendarRange, Circle, ExternalLink, Images, IndianRupee, KeyRound, Landmark, LayoutDashboard, LineChart, LogOut, Menu, MessageSquareQuote, Newspaper, Route, ScrollText, Search, Settings2, ShieldCheck, Sparkles, Users, Wand2, X, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import type { NavItem } from "./nav";

const ICONS: Record<string, LucideIcon> = { BarChart3, BedDouble, Bell, BookOpenCheck, CalendarDays, Clapperboard, CalendarHeart, CalendarRange, Circle, Images, IndianRupee, KeyRound, Landmark, LayoutDashboard, LineChart, MessageSquareQuote, Newspaper, Route, ScrollText, Settings2, ShieldCheck, Sparkles, Users, Wand2 };

interface ShellUser {
  name: string;
  email: string;
  roles: string;
}

/** Admin chrome after the Final admin prototype: navy sidebar, sticky top bar, cream page. */
export function AdminShell({ items, user, env, canSearch, children }: { items: NavItem[]; user: ShellUser; env: string; canSearch: boolean; children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const groups = [...new Set(items.map((i) => i.group))];
  const active = (href: string) => (href === "/admin" ? path === "/admin" : path === href || path.startsWith(href + "/"));
  const display = user.name || user.email;
  const initial = (display.trim()[0] ?? "A").toUpperCase();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const signOut = async () => {
    await fetch("/api/v1/auth/sign-out", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  };

  return (
    <div className="adm adm-shell">
      <aside className={cn("adm-side", open && "is-open")} aria-label="Admin navigation">
        <Link href="/admin" className="adm-side__brand" onClick={() => setOpen(false)}>
          <Image className="adm-side__logo" src="/images/brand/monogram-oval-ivory.webp" alt="" width={180} height={246} />
          <span>
            <b>ANANTA VIHARA</b>
            <small>Admin · Thirukolur</small>
          </span>
        </Link>
        <nav className="adm-nav">
          {groups.map((g) => (
            <div key={g} className="adm-nav__group">
              <p className="adm-nav__label">{g}</p>
              {items
                .filter((i) => i.group === g)
                .map((i) => {
                  const Icon = ICONS[i.icon] ?? Circle;
                  const on = active(i.href);
                  return (
                    <Link key={i.href} href={i.href} onClick={() => setOpen(false)} aria-current={on ? "page" : undefined} className={cn("adm-nav__item", on && "is-active")}>
                      <Icon strokeWidth={1.9} aria-hidden /> {i.label}
                    </Link>
                  );
                })}
            </div>
          ))}
        </nav>
        <div className="adm-side__foot">
          <b>{display}</b>
          <span className="block truncate">{user.roles}</span>
          <div className="mt-2 flex gap-4">
            <Link href="/" target="_blank">View site</Link>
            <button type="button" onClick={signOut}>Sign out</button>
          </div>
        </div>
      </aside>
      {open && <div className="adm-scrim lg:hidden" onClick={() => setOpen(false)} aria-hidden />}

      <div className="adm-main">
        <header className="adm-top">
          <button type="button" className="adm-top__menu" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"}>
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
          {canSearch && (
            <form className="adm-top__search" action="/admin/reservations" role="search">
              <Search aria-hidden />
              <input name="q" type="search" placeholder="Search bookings: reference, name, phone…" aria-label="Search bookings" />
            </form>
          )}
          {env !== "production" && (
            <span className={cn("adm-env", env === "staging" && "adm-env--staging")}>
              <i aria-hidden /> {env === "staging" ? "Staging" : "Development · demo data"}
            </span>
          )}
          <div className="adm-top__right">
            <Link href="/" target="_blank" className="adm-iconbtn" aria-label="View website" title="View website">
              <ExternalLink aria-hidden />
            </Link>
            {items.some((i) => i.href === "/admin/notifications") && (
              <Link href="/admin/notifications" className="adm-iconbtn" aria-label="Notifications" title="Notifications">
                <Bell aria-hidden />
              </Link>
            )}
            <div className="adm-who">
              <span className="adm-who__av" aria-hidden>{initial}</span>
              <span>
                <b>{display}</b>
                <small>{user.roles}</small>
              </span>
            </div>
            <button type="button" className="adm-iconbtn" onClick={signOut} aria-label="Sign out" title="Sign out">
              <LogOut aria-hidden />
            </button>
          </div>
        </header>
        <main className="adm-page">{children}</main>
      </div>
    </div>
  );
}
