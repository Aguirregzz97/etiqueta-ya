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
  return process.env.STRIPE_SECRET_KEY?.startsWith("sk_test_") ?? true;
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
