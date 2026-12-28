"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Ic } from "@/components/avx/Icon";
import { Modal } from "@/components/avx/kit";
import type { NavItem } from "./nav";

interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

/** Chrome offers the install once, soon after the page loads, so it is kept here until the button is pressed. */
let offer: InstallEvent | null = null;
const watchers = new Set<() => void>();
const tell = () => watchers.forEach((w) => w());
const standalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
const subscribe = (w: () => void) => {
  watchers.add(w);
  const mode = window.matchMedia("(display-mode: standalone)");
  mode.addEventListener("change", w);
  return () => { watchers.delete(w); mode.removeEventListener("change", w); };
};
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); offer = e as InstallEvent; tell(); });
  window.addEventListener("appinstalled", () => { offer = null; tell(); });
}

const AWAY = 60_000;

/** Registers the app and, when someone comes back to it, fetches the latest bookings and changes. */
export function AdminAppSupport() {
  const router = useRouter();
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register("/admin-app/sw.js", { scope: "/admin", updateViaCache: "none" }).catch(() => {});
    let left = 0;
    const seen = () => {
      if (document.visibilityState === "hidden") left = Date.now();
      else if (left && Date.now() - left > AWAY) router.refresh();
    };
    document.addEventListener("visibilitychange", seen);
    return () => document.removeEventListener("visibilitychange", seen);
  }, [router]);
  return null;
}

/** Installs the admin as an app. Browsers that don't offer it get the steps instead. Hidden inside the app itself. */
export function InstallApp({ className }: { className?: string }) {
  const inApp = useSyncExternalStore(subscribe, standalone, () => true);
  const [help, setHelp] = useState(false);
  if (inApp) return null;
  const install = async () => {
    if (!offer) return setHelp(true);
    const o = offer;
    await o.prompt();
    if ((await o.userChoice).outcome === "accepted") offer = null;
  };
  return (
    <>
      <button type="button" className={className} onClick={() => void install()}><Ic n="in" /> Install app</button>
      <Modal open={help} onClose={() => setHelp(false)} eyebrow="Admin app" title="Install the admin on this device">
        <ul className="appsteps">
          <li><b>iPhone or iPad</b>Open this page in Safari. Tap Share, then “Add to Home Screen”, then Add.</li>
          <li><b>Android</b>Open this page in Chrome. Tap the ⋮ menu, then “Install app” or “Add to Home screen”.</li>
          <li><b>Computer</b>Open this page in Chrome or Edge and press the install icon at the right end of the address bar.</li>
        </ul>
        <p className="hint">It&apos;s the same admin with the same sign-in. A change made in the app is on the website straight away.</p>
      </Modal>
    </>
  );
}

const TABS = ["/admin", "/admin/reservations", "/admin/calendar", "/admin/payments", "/admin/guests", "/admin/housekeeping", "/admin/pictures"];
const SHORT: Record<string, string> = { "/admin": "Overview", "/admin/pictures": "Pictures" };

/** The bar at the bottom on phones: the four pages this person uses most, and the full menu. */
export function AppTabs({ items, active, onMenu, menuOpen }: { items: (NavItem & { locked: boolean })[]; active?: string; onMenu: () => void; menuOpen: boolean }) {
  const tabs = TABS.flatMap((href) => items.filter((i) => i.href === href && !i.locked)).slice(0, 4);
  return (
    <nav className="adm-tabs" aria-label="Quick menu">
      {tabs.map((i) => (
        <Link key={i.href} href={i.href} aria-current={i.href === active ? "page" : undefined}><Ic n={i.icon} />{SHORT[i.href] ?? i.label}</Link>
      ))}
      <button type="button" aria-expanded={menuOpen} onClick={onMenu}><Ic n="menu" />Menu</button>
    </nav>
  );
}
