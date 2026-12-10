// Turns cart items into frozen order lines. Pure: the caller supplies the
// exchange rate and which design files the payer may use.
import type Stripe from "stripe";
import type { ShippingChoice } from "@/lib/shipping/choices";
import { describeItem, priceItem, pricePartsOf } from "@/lib/cart/kinds";
import { designFileIdOf } from "@/lib/cart/kinds/digital-label";
import type { CartItem, PriceContext } from "@/lib/cart/types";
import type { LaserFormatId } from "@/lib/laser/formats";
import { laserPrintSpecOf, printSpecOf } from "@/lib/print/print-spec";
import type { OrderLineDraft } from "./types";

export type LineProblemReason =
  "unavailable" | "legacy-design" | "design-unavailable";

export interface LineProblem {
  lineId: string;
  reason: LineProblemReason;
}

/**
 * The most Stripe charges in one payment: 8 digits of centavos
 * ($999,999.99 MXN). Larger orders are arranged by hand.
 */
export const MAX_CHECKOUT_CENTAVOS = 99_999_999;

export function toCentavos(mxn: number): number {
  return Math.round(mxn * 100);
}

export function buildOrderLines(
  items: CartItem[],
  ctx: PriceContext,
  usableDesignIds: Set<string>,
): { lines: OrderLineDraft[]; problems: LineProblem[] } {
  const lines: OrderLineDraft[] = [];
  const problems: LineProblem[] = [];
  for (const item of items) {
    const unitPrice = priceItem(item, ctx);
    // Unpriced lines stay in the cart; they are neither paid nor a problem.
    if (unitPrice === null) continue;
    const designFileId = designFileIdOf(item);
    if (
      (item.kind === "digital-label" || item.kind === "laser-label") &&
      designFileId === null
    ) {
      problems.push({ lineId: item.id, reason: "legacy-design" });
      continue;
    }
    if (designFileId !== null && !usableDesignIds.has(designFileId)) {
      problems.push({ lineId: item.id, reason: "design-unavailable" });
      continue;
    }
    const description = describeItem(item, ctx.settings);
    lines.push({
      cartLineId: item.id,
      position: lines.length,
      kind: item.kind,
      config: item.config,
      title: description.title,
      details: description.details,
      quantity: item.quantity,
      unitCentavos: toCentavos(unitPrice),
      designFileId,
      // The job charge in this price (0 when the threshold waived it), for
      // the sales dashboard.
      fixedCentavos:
        item.kind === "digital-label" || item.kind === "laser-label"
          ? toCentavos(pricePartsOf(item, ctx)?.fixed ?? 0)
          : null,
      // The planilla this price used, for the print files.
      printSpec:
        item.kind === "digital-label"
          ? printSpecOf(ctx.settings.digital)
          : item.kind === "laser-label"
            ? laserPrintSpecOf(
                (item.config as { formatId: LaserFormatId }).formatId,
                ctx.settings.laser,
              )
            : null,
    });
  }
  return { lines, problems };
}

export function orderTotalCentavos(
  lines: Pick<OrderLineDraft, "unitCentavos" | "quantity">[],
): number {
  return lines.reduce((sum, l) => sum + l.unitCentavos * l.quantity, 0);
}

/**
 * Whether these priced lines fit in one Stripe payment, totalled the way
 * checkout does (unit price in centavos × quantity, plus shipping). "line": a single line
 * is already over the maximum, so splitting the order won't help.
 */
export function checkoutLimit(
  lines: { unitPrice: number | null; quantity: number }[],
  /** Shipping, which counts toward the order's total. */
  extraCentavos = 0,
): "ok" | "order" | "line" {
  const priced = lines.flatMap((l) =>
    l.unitPrice === null
      ? []
      : [{ unitCentavos: toCentavos(l.unitPrice), quantity: l.quantity }],
  );
  if (priced.some((l) => orderTotalCentavos([l]) > MAX_CHECKOUT_CENTAVOS)) {
    return "line";
  }
  return orderTotalCentavos(priced) + extraCentavos > MAX_CHECKOUT_CENTAVOS
    ? "order"
    : "ok";
}

export function stripeLineItems(
  lines: OrderLineDraft[],
): Stripe.Checkout.SessionCreateParams.LineItem[] {
  return lines.map((line) => {
    const description = line.details.join(" · ");
    return {
      quantity: line.quantity,
      price_data: {
        currency: "mxn",
        unit_amount: line.unitCentavos,
        product_data: description
          ? { name: line.title, description }
          : { name: line.title },
      },
    };
  });
}

/** Stripe's shipping fields: null is pickup (no address, no charge). */
/** One shipping choice as a Stripe shipping rate (IVA included). */
function shippingRateData(
  choice: ShippingChoice,
): Stripe.Checkout.SessionCreateParams.ShippingOption.ShippingRateData {
  const days = choice.days;
  return {
    type: "fixed_amount",
    display_name:
      choice.carrier === null
        ? "Envío a domicilio"
        : choice.speed === "express"
          ? "Envío express"
          : "Envío estándar",
    fixed_amount: { amount: toCentavos(choice.mxn), currency: "mxn" },
    tax_behavior: "inclusive",
    ...(days !== null && days > 0
      ? {
          delivery_estimate: {
            minimum: { unit: "day" as const, value: days },
            maximum: { unit: "day" as const, value: days },
          },
        }
      : {}),
  };
}

/** The choices as the session's shipping options, Estándar first. */
export function stripeShippingOptions(
  choices: ShippingChoice[],
): Stripe.Checkout.SessionCreateParams.ShippingOption[] {
  return choices.map((c) => ({ shipping_rate_data: shippingRateData(c) }));
}
