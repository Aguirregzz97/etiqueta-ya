// Sentry options shared by the browser, server and edge runtimes. Sentry is
// on only where NEXT_PUBLIC_SENTRY_DSN is set (Vercel); local dev, tests and
// CI send nothing. The environment comes from Vercel (production/preview).
import type { BrowserOptions } from "@sentry/nextjs";
import { scrubBreadcrumb, scrubEvent, scrubLog } from "./scrub";

export const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN;

/**
 * Errors and tracing (Sentry's recommended base), without customer data:
 * no identity, cookies, bodies (checkout and the Stripe webhook carry names,
 * emails and addresses), query strings (the `?t=` order token), database
 * values or local variables.
 */
export const baseOptions = {
  dsn: SENTRY_DSN,
  enabled: Boolean(SENTRY_DSN),
  // 10 % of requests in production. All of them in `pnpm dev`, which only
  // reports when the DSN is added to .env.local.
  tracesSampleRate: process.env.NODE_ENV === "development" ? 1.0 : 0.1,
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: {
      deny: ["forwarded", "-ip", "remote-", "via", "-user", "referer"],
    },
    httpBodies: [],
    urlQueryParams: false,
    databaseQueryData: false,
    stackFrameVariables: false,
  },
  beforeSend: scrubEvent,
  beforeSendTransaction: scrubEvent,
  beforeSendLog: scrubLog,
  beforeBreadcrumb: scrubBreadcrumb,
} satisfies BrowserOptions;
