"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { BarChart3, BedDouble, Bell, BookOpenCheck, CalendarDays, Clapperboard, CalendarHeart, CalendarRange, Circle, Images, IndianRupee, KeyRound, Landmark, LayoutDashboard, LineChart, Menu, MessageSquareQuote, Newspaper, Route, ScrollText, Settings2, ShieldCheck, Sparkles, Users, Wand2, X, type LucideIcon } from "lucide-react";

const ICONS: Record<string, LucideIcon> = { BarChart3, BedDouble, Bell, BookOpenCheck, CalendarDays, Clapperboard, CalendarHeart, CalendarRange, Circle, Images, IndianRupee, KeyRound, Landmark, LayoutDashboard, LineChart, MessageSquareQuote, Newspaper, Route, ScrollText, Settings2, ShieldCheck, Sparkles, Users, Wand2 };
import { cn } from "@/lib/cn";
import type { NavItem } from "./nav";

export function Sidebar({ items, user }: { items: NavItem[]; user: { name: string; email: string; roles: string } }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const groups = [...new Set(items.map((i) => i.group))];
  const active = (href: string) => (href === "/admin" ? path === "/admin" : path === href || path.startsWith(href + "/"));
  const nav = (
    <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Admin">
      {groups.map((g) => (
        <div key={g} className="mb-5">
          <p className="px-3 pb-2 text-[0.62rem] font-semibold tracking-[0.2em] text-ivory/35 uppercase">{g}</p>
          <ul className="space-y-0.5">
            {items
              .filter((i) => i.group === g)
              .map((i) => {
                const Icon = ICONS[i.icon] ?? Circle;
                const on = active(i.href);
                return (
                  <li key={i.href}>
                    <Link
                      href={i.href}
                      onClick={() => setOpen(false)}
                      aria-current={on ? "page" : undefined}
                      className={cn("flex items-center gap-3 rounded-md px-3 py-2 text-[0.85rem] transition-colors", on ? "bg-ivory/10 text-gold" : "text-ivory/70 hover:bg-ivory/5 hover:text-ivory")}
                    >
                      <Icon size={16} strokeWidth={1.75} /> {i.label}
                    </Link>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </nav>
  );
  return (
    <>
      <div className="sticky top-0 z-40 flex items-center justify-between bg-forest-deep px-4 py-3 text-ivory lg:hidden">
        <Image src="/images/brand/logo-ivory.png" alt="Ananta Vihara" width={110} height={36} className="h-8 w-auto" />
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Menu" className="p-2">
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>
      <aside className={cn("fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-forest-deep text-ivory transition-transform lg:translate-x-0", open ? "translate-x-0" : "-translate-x-full")}>
        <Link href="/admin" className="flex items-center gap-3 border-b border-ivory/10 px-6 py-5">
          <Image src="/images/brand/logo-ivory.png" alt="Ananta Vihara" width={130} height={42} className="h-9 w-auto" />
        </Link>
        {nav}
        <div className="border-t border-ivory/10 px-5 py-4 text-xs">
          <p className="truncate font-medium text-ivory">{user.name || user.email}</p>
          <p className="truncate text-ivory/45">{user.roles}</p>
          <div className="mt-3 flex gap-4">
            <Link href="/" className="text-ivory/60 hover:text-gold" target="_blank">
              View site
            </Link>
            <button
              type="button"
              className="text-ivory/60 hover:text-gold"
              onClick={async () => {
                await fetch("/api/v1/auth/sign-out", { method: "POST" });
                router.push("/admin/login");
                router.refresh();
              }}
            >
              Sign out
            </button>
          </div>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}
    </>
  );
}
