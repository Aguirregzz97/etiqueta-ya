// From carriers' rates to what the cart offers (pure): "Estándar", the
// cheapest door delivery, and "Express", the cheapest next-day one when
// Estándar is slower. Customer price = quote + Ajustes' extra, rounded up
// to whole pesos (IVA included in both).
import type { ShippingSettings } from "@/lib/settings/schema";

export const SHIPPING_SPEEDS = ["standard", "express"] as const;
export type ShippingSpeed = (typeof SHIPPING_SPEEDS)[number];

/** The parts of an Envia rate we use. */
export interface EnviaRate {
  carrier: string;
  carrierDescription?: string;
  service: string;
  serviceDescription?: string;
  /** 0 door to door, 1 branch to door, 2 door to branch, 3 branch to branch. */
  dropOff: number;
  deliveryEstimate?: string | null;
  deliveryDate?: { dateDifference?: number | null } | null;
  totalPrice: number;
  currency: string;
}

export interface ShippingChoice {
  speed: ShippingSpeed;
  /** What the customer pays, MXN, IVA included. */
  mxn: number;
  /** Calendar days to arrive, as the carrier estimates (null: unknown). */
  days: number | null;
  /** The carrier's quote behind it (null when nothing ships). */
  carrier: string | null;
  carrierName: string | null;
  service: string | null;
  serviceName: string | null;
  quoteMxn: number | null;
}

const daysOf = (r: EnviaRate): number | null => {
  const d = r.deliveryDate?.dateDifference;
  return typeof d === "number" && Number.isFinite(d) && d >= 0 ? d : null;
};

function choice(
  speed: ShippingSpeed,
  r: EnviaRate,
  env: ShippingSettings,
): ShippingChoice {
  return {
    speed,
    mxn: Math.ceil(r.totalPrice + env.extraMxn),
    days: daysOf(r),
    carrier: r.carrier,
    carrierName: r.carrierDescription?.trim() || r.carrier,
    service: r.service,
    serviceName: r.serviceDescription?.trim() || r.service,
    quoteMxn: r.totalPrice,
  };
}

/** Cheapest first; same price, faster first. */
function cheapest(rates: EnviaRate[]): EnviaRate | undefined {
  return [...rates].sort(
    (a, b) =>
      a.totalPrice - b.totalPrice || (daysOf(a) ?? 99) - (daysOf(b) ?? 99),
  )[0];
}

export function shippingChoices(
  rates: EnviaRate[],
  env: ShippingSettings,
): ShippingChoice[] {
  const usable = rates.filter(
    (r) =>
      r.currency === "MXN" &&
      Number.isFinite(r.totalPrice) &&
      r.totalPrice > 0 &&
      (env.carriers as string[]).includes(r.carrier) &&
      // Always to the customer's door; from a branch only if allowed.
      (r.dropOff === 0 || (env.branchDropOff && r.dropOff === 1)),
  );
  const standard = cheapest(usable);
  if (!standard) return [];
  const out = [choice("standard", standard, env)];
  const standardDays = daysOf(standard);
  if (standardDays === null || standardDays > 1) {
    const rate = cheapest(
      usable.filter((r) => {
        const d = daysOf(r);
        return d !== null && d <= 1;
      }),
    );
    if (rate) {
      const express = choice("express", rate, env);
      // Rounded to the same peso (or less): the faster one alone, so each
      // offered price stands for one service (payment matches by amount).
      if (express.mxn <= out[0].mxn) return [{ ...express, speed: "standard" }];
      out.push(express);
    }
  }
  return out;
}

/** Nothing to ship (only software): free. */
export const NOTHING_TO_SHIP: ShippingChoice = {
  speed: "standard",
  mxn: 0,
  days: null,
  carrier: null,
  carrierName: null,
  service: null,
  serviceName: null,
  quoteMxn: null,
};

export function findChoice(
  choices: ShippingChoice[],
  speed: ShippingSpeed,
): ShippingChoice | null {
  return choices.find((c) => c.speed === speed) ?? null;
}

/** Where the choices came from: live carrier quotes, or nothing to ship. */
export type ShippingSource = "envia" | "none";

export interface ShippingQuote {
  source: ShippingSource;
  choices: ShippingChoice[];
}

/** Frozen on the order: what shipping was charged for and how to send it. */
export interface OrderShipping extends ShippingChoice {
  source: ShippingSource;
  /** The extra from Ajustes at the time (in `mxn`). */
  extraMxn: number;
  parcels: {
    box: string;
    lengthCm: number;
    widthCm: number;
    heightCm: number;
    weightKg: number;
  }[];
}

/**
 * What the server offered Stripe for an order's shipping (on each address
 * the customer completes). Payment matches the amount
 * Stripe charged against these; the latest match is frozen as the order's
 * OrderShipping.
 */
export interface ShippingOffer extends ShippingQuote {
  /** Unique per offer: the newest one is the one Stripe must show. */
  id: string;
  /** The address's postal code. */
  postalCode: string | null;
  extraMxn: number;
  parcels: OrderShipping["parcels"];
  /** ISO time it was offered. */
  at: string;
}

/** Most offers kept per order (address edits); older ones drop off. */
export const MAX_SHIPPING_OFFERS = 20;
