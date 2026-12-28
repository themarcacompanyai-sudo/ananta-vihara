import type { NextConfig } from "next";
import { LEGACY_REDIRECTS } from "./src/lib/legacy-redirects";

const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname : undefined;

// Google's map script needs these, and only when its key is set (developers.google.com/maps/documentation/javascript/content-security-policy).
const googleMap = Boolean(process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY);
// Esri's sharp satellite pictures, only when their key is set.
const esriMap = process.env.NEXT_PUBLIC_ARCGIS_API_KEY?.trim() ? " https://ibasemaps-api.arcgis.com" : "";
const forMap = (sources: string) => (googleMap ? ` ${sources}` : "");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(self), payment=(self \"https://checkout.razorpay.com\")" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' https://checkout.razorpay.com https://www.googletagmanager.com" + (process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "") + forMap("https://maps.googleapis.com https://maps.gstatic.com"),
      "style-src 'self' 'unsafe-inline'" + forMap("https://fonts.googleapis.com"),
      "img-src 'self' data: blob: https://*.tile.openstreetmap.org https://tiles.maps.eox.at https://*.razorpay.com" + esriMap + (supabaseHost ? ` https://${supabaseHost}` : "") + forMap("https://*.googleapis.com https://*.gstatic.com https://*.google.com https://*.ggpht.com"),
      "media-src 'self' blob:" + (supabaseHost ? ` https://${supabaseHost}` : ""),
      "font-src 'self' data:" + forMap("https://fonts.gstatic.com"),
      "connect-src 'self' https://*.razorpay.com https://www.google-analytics.com https://tiles.openfreemap.org https://tiles.maps.eox.at" + esriMap + (supabaseHost ? ` https://${supabaseHost} wss://${supabaseHost}` : "") + forMap("https://*.googleapis.com https://*.gstatic.com https://*.google.com data: blob:"),
      "worker-src 'self' blob:",
      "frame-src https://api.razorpay.com https://checkout.razorpay.com https://www.google.com https://maps.google.com",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'self'",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "postgres", "fontkit"],
  // The PDF's fonts are read at run time, which the build can't see.
  outputFileTracingIncludes: { "/api/v1/journey/*/pdf": ["./src/server/data/fonts/*.ttf"] },
  poweredByHeader: false,
  // Trailing slashes are handled in redirects() so legacy URLs redirect in one hop.
  skipTrailingSlashRedirect: true,
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: supabaseHost ? [{ protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/public/**" }] : [],
  },
  experimental: { optimizePackageImports: ["lucide-react"] },
  // Old WordPress URLs -> new routes (REDIRECT_MAP.md). 301 as search engines expect for a site move.
  async redirects() {
    // Old URLs end in "/": match both forms so each is a single hop.
    const legacy = LEGACY_REDIRECTS.flatMap(({ source, destination }) => [
      { source, destination, statusCode: 301 as const },
      { source: `${source}/`, destination, statusCode: 301 as const },
    ]);
    // Everything else: one canonical form without the trailing slash (replaces Next's built-in redirect).
    return [...legacy, { source: "/:path+/", destination: "/:path+", statusCode: 308 as const }];
  },
  async rewrites() {
    const sections = ["accommodation", "account", "book", "booking", "contact", "destinations", "festivals", "journal", "journey-planner", "pay", "pilgrimage-guides", "policies", "rooms", "temples", "travel-guides"];
    return [
      { source: "/", destination: "/en" },
      // The section page and the pages under it are separate rules. With one ":path*" rule, Vercel answered the
      // in-app request for sections that have a [slug] page with an error, forcing a full reload.
      ...sections.flatMap(section => [
        { source: `/${section}`, destination: `/en/${section}` },
        { source: `/${section}/:path+`, destination: `/en/${section}/:path+` },
      ]),
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // The admin app's worker lives outside /admin but looks after it, and must never be an old copy.
      { source: "/admin-app/sw.js", headers: [{ key: "Service-Worker-Allowed", value: "/admin" }, { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] },
    ];
  },
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;
