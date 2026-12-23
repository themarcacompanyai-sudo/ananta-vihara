"use client";

import Image from "next/image";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * Brand loader for in-site navigation. Deliberately not a loading.tsx boundary: that
 * would stream pages with status 200 before they can return 404 or redirect.
 * Appears only if the next page takes more than ~250 ms; clears when the URL changes.
 */
export function RouteLoader() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [pending, setPending] = useState<string | null>(null);

  // Navigation finished: the URL changed, so drop any pending state.
  const here = `${pathname}?${search}`;
  const [last, setLast] = useState(here);
  if (last !== here) {
    setLast(here);
    setPending(null);
  }

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname.startsWith("/api/") || url.pathname.startsWith("/admin")) return;
      if (url.pathname === location.pathname && url.search === location.search) return; // same page or #anchor
      setPending(url.pathname + url.search);
    };
    // Capture phase: Next's <Link> calls preventDefault in its own handler, so listen before it.
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  if (!pending) return null;
  return (
    <div className="av-route-loader" role="status" aria-live="polite">
      <div className="av-loader-mark">
        <span className="av-loader-ring" />
        <Image src="/images/brand/monogram-slate.png" alt="" width={100} height={127} className="h-12 w-auto" unoptimized />
      </div>
      <span className="sr-only">Loading · ஏற்றுகிறது</span>
    </div>
  );
}
