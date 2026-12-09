// What reports may carry to Sentry, on top of `dataCollection` in
// `options.ts`. Pure. No customer data: addresses lose their query string
// (the "Ver mi pedido" link's `?t=` token opens an order on any device),
// messages lose emails, tokens and failed queries' values (Drizzle puts
// `params: …` in its error messages), and requests lose the Referer (the
// page's full address). Paths stay, since they say where it broke (only the
// owner sees Sentry).
import type { Breadcrumb, Event, Log } from "@sentry/nextjs";

/** The address without its query string or hash. */
export function scrubUrl(url: string): string {
  return url.replace(/[?#][\s\S]*$/, "");
}

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const ABSOLUTE_URL = /(https?:\/\/[^\s?#"'<>]+)[?#][^\s"'<>]*/g;
const ORDER_TOKEN = /([?&]t=)[^&#\s"'<>]+/g;
const QUERY_PARAMS = /params: [\s\S]*/g;

/** Free text (error messages, log lines) without customer data. */
export function scrubText(text: string): string {
  return text
    .replace(QUERY_PARAMS, "params: [omitido]")
    .replace(ABSOLUTE_URL, "$1")
    .replace(ORDER_TOKEN, "$1[omitido]")
    .replace(EMAIL, "[correo]");
}

/** Every string inside a value (arrays and plain objects included). */
export function scrubValue(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return scrubText(value);
  if (depth > 5 || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((v) => scrubValue(v, depth + 1));
  return Object.fromEntries(
    Object.entries(value).map(([k, v]) => [k, scrubValue(v, depth + 1)]),
  );
}

const URL_KEYS = ["url", "from", "to"] as const;

/**
 * Navigation and fetch breadcrumbs record full addresses; console ones, the
 * logged text and its arguments (raw errors, with query values).
 */
export function scrubBreadcrumb<B extends Breadcrumb>(crumb: B): B {
  const out = { ...crumb };
  if (out.message) out.message = scrubText(out.message);
  if (out.data) {
    const data = scrubValue(out.data) as Record<string, unknown>;
    for (const key of URL_KEYS) {
      if (typeof data[key] === "string") data[key] = scrubUrl(data[key]);
    }
    out.data = data;
  }
  return out;
}

const SPAN_URL_KEYS = ["url.full", "http.url", "url"] as const;

/** Error events (`beforeSend`) and traced requests (`beforeSendTransaction`). */
export function scrubEvent<E extends Event>(event: E): E {
  const out: E = { ...event };
  // No customer identity (email, IP) on reports.
  delete out.user;
  if (out.message) out.message = scrubText(out.message);
  if (out.exception?.values) {
    out.exception = {
      ...out.exception,
      values: out.exception.values.map((v) =>
        v.value ? { ...v, value: scrubText(v.value) } : v,
      ),
    };
  }
  if (out.request) {
    out.request = { ...out.request };
    if (out.request.url) out.request.url = scrubUrl(out.request.url);
    delete out.request.query_string;
    delete out.request.cookies;
    delete out.request.data;
    if (out.request.headers) {
      out.request.headers = Object.fromEntries(
        Object.entries(out.request.headers).filter(
          ([name]) => name.toLowerCase() !== "referer",
        ),
      );
    }
  }
  if (out.breadcrumbs) out.breadcrumbs = out.breadcrumbs.map(scrubBreadcrumb);
  if (out.extra) out.extra = scrubValue(out.extra) as Record<string, unknown>;
  if (out.spans) {
    out.spans = out.spans.map((span) => {
      const data = span.data ? { ...span.data } : undefined;
      if (data) {
        for (const key of SPAN_URL_KEYS) {
          if (typeof data[key] === "string") data[key] = scrubUrl(data[key]);
        }
      }
      return {
        ...span,
        ...(span.description
          ? { description: scrubText(span.description) }
          : {}),
        ...(data ? { data } : {}),
      };
    });
  }
  return out;
}

/** Log lines (`beforeSendLog`): the app's console.error / warn output. */
export function scrubLog(log: Log): Log {
  const attributes = log.attributes
    ? Object.fromEntries(
        Object.entries(log.attributes).map(([key, value]) => [
          key,
          typeof value === "string" ? scrubText(value) : value,
        ]),
      )
    : undefined;
  return {
    ...log,
    message: scrubText(String(log.message)),
    ...(attributes ? { attributes } : {}),
  };
}
