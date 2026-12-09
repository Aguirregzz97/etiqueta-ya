"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { analyticsUrl } from "@/lib/analytics-url";

/**
 * Vercel Web Analytics and Speed Insights (they report only on Vercel),
 * with every address cleaned first: no query strings (order link tokens),
 * no order ids, no staff pages.
 */
export function SiteAnalytics() {
  return (
    <>
      <Analytics
        beforeSend={(event) => {
          const url = analyticsUrl(event.url);
          return url ? { ...event, url } : null;
        }}
      />
      <SpeedInsights
        beforeSend={(event) => {
          const url = analyticsUrl(event.url);
          return url ? { ...event, url } : null;
        }}
      />
    </>
  );
}
