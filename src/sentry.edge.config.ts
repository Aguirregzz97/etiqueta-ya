import * as Sentry from "@sentry/nextjs";
import { baseOptions } from "@/lib/monitoring/options";

Sentry.init({
  ...baseOptions,
  integrations: [
    // Answers the browser's reports (`tunnel: true`) and forwards them.
    Sentry.serveTunnelIntegration(),
    // Failures the app handles and logs (shop email not sent, webhook
    // failed, print file failed, …) arrive as Sentry Logs, linked to the
    // request's trace. Crashes are issues (`onRequestError`).
    Sentry.consoleLoggingIntegration({ levels: ["warn", "error"] }),
  ],
});
