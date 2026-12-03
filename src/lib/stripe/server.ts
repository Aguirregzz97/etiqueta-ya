import "server-only";
import { headers } from "next/headers";
import Stripe from "stripe";

let stripe: Stripe | undefined;

/** The Stripe client, or null when this environment has no key (e.g. Production before the live keys). */
export function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  stripe ??= new Stripe(key);
  return stripe;
}

export function stripeTestMode(): boolean {
  return process.env.STRIPE_SECRET_KEY?.includes("_test_") ?? true;
}

/** This request's origin, so Stripe returns to the same deployment (localhost, preview or production). */
export async function requestOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto =
    h.get("x-forwarded-proto") ??
    (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/**
 * Where links in emails point. In Production that is the canonical site
 * (BETTER_AUTH_URL), whatever address staff happened to use; elsewhere it is
 * this request's origin, so previews and localhost link to themselves.
 */
export async function siteOrigin(): Promise<string> {
  const canonical = process.env.BETTER_AUTH_URL;
  if (process.env.VERCEL_ENV === "production" && canonical) {
    try {
      return new URL(canonical).origin;
    } catch {
      // Malformed: fall back to the request.
    }
  }
  return requestOrigin();
}
