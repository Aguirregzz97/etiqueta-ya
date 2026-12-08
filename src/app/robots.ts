import type { MetadataRoute } from "next";
import { isProduction, siteUrl } from "@/lib/site-url";

/** Search engines only index production; staging and previews never. */
export default function robots(): MetadataRoute.Robots {
  if (!isProduction()) {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Cart, account and order pages stay crawlable so engines read their
      // noindex (blocked, a shared link could be listed as a bare address).
      disallow: ["/admin", "/api"],
    },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
