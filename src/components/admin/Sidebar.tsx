"use client";

import Image from "next/image";
import Link from "next/link";
import { AdminAppSupport, AppTabs, InstallApp } from "./AdminApp";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Ic, IconSprite } from "@/components/avx/Icon";
import { toast, Toaster } from "@/components/avx/kit";
import { apiCall } from "./ApiForm";
import { Bell, ExternalLink, LogOut, Menu, Search, X } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Badges, NavItem } from "./nav";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

interface ShellUser {
  name: string;
  email: string;
  roles: string;
}

export interface ShellNavItem extends NavItem {
  locked: boolean;
}

export interface ViewAs {
  current: string;
  options: { value: string; label: string }[];
}

/** Admin chrome after the Final admin prototype: navy sidebar, sticky top bar, cream page. */
export function AdminShell({ items, badges, user, env, canSearch, viewAs, children }: { items: ShellNavItem[]; badges: Badges; user: ShellUser; env: string; canSearch: boolean; viewAs: ViewAs | null; children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const groups = [...new Set(items.map((i) => i.group))];
  // The longest matching address wins, so /admin/ads/meta doesn't also light up "All ads".
  const activeHref = items.map((i) => i.href).filter((h) => (h === "/admin" ? path === h : path === h || path.startsWith(h + "/"))).sort((a, b) => b.length - a.length)[0];
  const [switching, setSwitching] = useState(false);
  const display = user.name || user.email;
  const initial = (display.trim()[0] ?? "A").toUpperCase();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // A page the person may not open sends them here with ?denied=; say so once and tidy the address.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("denied")) return;
    toast("Your role doesn't include that page", "error");
    url.searchParams.delete("denied");
    window.history.replaceState(null, "", url);
  }, [path]);

  const switchRole = async (role: string) => {
    setSwitching(true);
    try {
      await apiCall("/api/v1/admin/view-as", "POST", { role });
      window.location.assign("/admin");
    } catch (e) {
      setSwitching(false);
      toast(e instanceof Error ? e.message : "Could not switch role", "error");
    }
  };

  const signOut = async () => {
    await fetch("/api/v1/auth/sign-out", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  };

  return (
    <div className="adm adm-shell">
      <IconSprite />
      <Toaster />
      <AdminAppSupport />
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
                  const on = i.href === activeHref;
                  const count = i.badge ? badges[i.badge] : 0;
                  if (i.locked)
                    return (
                      <span key={i.href} className="adm-nav__item is-locked" aria-disabled="true" title="Your role doesn't include this">
                        <Ic n={i.icon} /> {i.label}
                      </span>
                    );
                  return (
                    <Link key={i.href} href={i.href} onClick={() => setOpen(false)} aria-current={on ? "page" : undefined} className={cn("adm-nav__item", on && "is-active")}>
                      <Ic n={i.icon} /> {i.label}
                      {count > 0 && <span className="adm-nav__badge">{count}</span>}
                    </Link>
                  );
                })}
            </div>
          ))}
        </nav>
        <div className="adm-side__foot">
          <b>{display}</b>
          <span className="block truncate">{user.roles}</span>
          <InstallApp className="adm-side__install" />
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
            <button type="button" className="adm-iconbtn" aria-label="What needs attention" title="What needs attention" onClick={() => toast(`${plural(badges.bookings, "enquiry", "enquiries")} · ${plural(badges.leads, "new lead", "new leads")} · ${plural(badges.social, "post", "posts")} to review`)}>
              <Bell aria-hidden />
              {badges.bookings + badges.leads + badges.social > 0 && <span className="adm-iconbtn__dot" />}
            </button>
            <div className="adm-who">
              <span className="adm-who__av" aria-hidden>{initial}</span>
              <span>
                {viewAs ? (
                  <select className="adm-who__role" aria-label="View as role" value={viewAs.current} disabled={switching} onChange={(e) => switchRole(e.target.value)}>
                    {viewAs.options.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <b>{display}</b>
                )}
                <small>{viewAs ? "View as role" : user.roles}</small>
              </span>
            </div>
            <button type="button" className="adm-iconbtn" onClick={signOut} aria-label="Sign out" title="Sign out">
              <LogOut aria-hidden />
            </button>
          </div>
        </header>
        <main className="adm-page">{children}</main>
        <AppTabs items={items} active={activeHref} menuOpen={open} onMenu={() => setOpen(!open)} />
      </div>
    </div>
  );
}
