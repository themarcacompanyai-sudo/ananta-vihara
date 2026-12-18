import type { MetadataRoute } from "next";
import { env } from "@/server/env";
import { absoluteUrl } from "@/server/seo";

export default function robots(): MetadataRoute.Robots {
  // Only production is indexable; staging and previews are closed to crawlers.
  if (env().APP_ENV !== "production") return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/account", "/book", "/booking/", "/journey-planner/i/", "/ta/account", "/ta/book", "/ta/booking/", "/ta/journey-planner/i/"] },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
