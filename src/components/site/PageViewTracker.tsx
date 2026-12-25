"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { keepAdClick } from "./ad-click";

function sessionId(): string {
  try {
    let id = sessionStorage.getItem("av_sid");
    if (!id) {
      id = crypto.randomUUID();
      sessionStorage.setItem("av_sid", id);
    }
    return id;
  } catch {
    return "anon";
  }
}

export function track(event: string, data: Record<string, string | undefined> = {}) {
  const body = JSON.stringify({ event, path: location.pathname, sessionId: sessionId(), referrer: document.referrer || undefined, ...data });
  if (navigator.sendBeacon) navigator.sendBeacon("/api/v1/analytics", new Blob([body], { type: "application/json" }));
  else fetch("/api/v1/analytics", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
}

function Tracker({ locale }: { locale: string }) {
  const pathname = usePathname();
  const search = useSearchParams();
  useEffect(() => {
    const click=(e:MouseEvent)=>{
      const a=e.target instanceof Element?e.target.closest("a"):null
      if(a?.origin===location.origin)track("internal_click",{locale})
    }
    document.addEventListener("click",click)
    const timer=setTimeout(()=>{if(!document.hidden)track("engaged",{locale})},30000)
    try{
      if(!sessionStorage.getItem("av_visit")){
        if(localStorage.getItem("av_seen"))track("return_visit",{locale})
        localStorage.setItem("av_seen","1")
        sessionStorage.setItem("av_visit","1")
      }
    }catch{}
    keepAdClick(search);
    track("page_view", {
      locale,
      utm_source: search.get("utm_source") ?? undefined,
      utm_medium: search.get("utm_medium") ?? undefined,
      utm_campaign: search.get("utm_campaign") ?? undefined,
    });
    return ()=>{clearTimeout(timer);document.removeEventListener("click",click)}
  }, [pathname, search, locale]);
  return null;
}

/** Cookieless first-party analytics: one random per-tab id, no personal data. */
export function PageViewTracker({ locale }: { locale: string }) {
  return (
    <Suspense fallback={null}>
      <Tracker locale={locale} />
    </Suspense>
  );
}
