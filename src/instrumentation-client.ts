import * as Sentry from "@sentry/nextjs";
import { baseOptions } from "@/lib/monitoring/options";

Sentry.init({
  ...baseOptions,
  // Through the site's own address, so ad blockers don't drop reports.
  tunnel: true,
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
