import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { crawlerName } from "@/lib/domain/crawlers";
import { internalKey } from "@/server/internal-key";

const LOCALES = ["en", "ta"] as const;

function withPathHeader(req: NextRequest): Headers {
  const h = new Headers(req.headers);
  h.set("x-pathname", req.nextUrl.pathname + req.nextUrl.search);
  return h;
}

/** Keeps Supabase auth cookies fresh on authenticated areas. Optimistic only: real checks happen server-side. */
async function refreshSupabase(req: NextRequest, res: NextResponse): Promise<NextResponse> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key || process.env.AUTH_PROVIDER === "dev") return res;
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => list.forEach(({ name, value, options }) => res.cookies.set(name, value, options)),
    },
  });
  await supabase.auth.getUser();
  return res;
}

export async function proxy(req: NextRequest, event: NextFetchEvent) {
  const { pathname } = req.nextUrl;
  const headers = withPathHeader(req);

  // Counted after the response, so crawlers never wait for it.
  const ua = req.headers.get("user-agent") ?? "";
  if (!pathname.startsWith("/admin") && crawlerName(ua)) {
    event.waitUntil(
      fetch(new URL("/api/v1/crawler", req.nextUrl.origin), { method: "POST", headers: { "Content-Type": "application/json", "x-av-internal": internalKey() }, body: JSON.stringify({ ua: ua.slice(0, 400), path: pathname }) }).catch(() => {}),
    );
  }

  if (pathname.startsWith("/admin")) {
    return refreshSupabase(req, NextResponse.next({ request: { headers } }));
  }

  const first = pathname.split("/")[1];
  if (first === "en") {
    const url = req.nextUrl.clone();
    url.pathname = pathname.replace(/^\/en(?=\/|$)/, "") || "/";
    return NextResponse.redirect(url, 308);
  }
  if ((LOCALES as readonly string[]).includes(first)) {
    headers.set("x-locale", first);
    const res = NextResponse.next({ request: { headers } });
    return pathname.includes("/account") ? refreshSupabase(req, res) : res;
  }

  // next.config routes these requests internally without changing origin.
  headers.set("x-locale", "en");
  const res = NextResponse.next({ request: { headers } });
  return pathname.startsWith("/account") ? refreshSupabase(req, res) : res;
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|images|favicon.ico|icon.png|apple-icon.png|robots.txt|sitemap.xml|manifest.webmanifest|.*\\.[a-z0-9]{2,5}$).*)"],
};
