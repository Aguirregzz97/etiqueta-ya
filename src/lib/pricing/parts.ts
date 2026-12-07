// What a price is made of, for the customer: the products themselves, the
// per-job charge and IVA. The parts always add up to the total, in centavos.
// For USD-priced Tienda products IVA is the rest of a price rounded once
// after IVA (listPriceMxn), so it can be a centavo off 16 % of the row above.
import { IVA_RATE } from "@/lib/configurator/pricing-config";
import { round2 } from "./list-price";

export interface PriceParts {
  /** Labels, sheets or products, before IVA. */
  items: number;
  /** Per-job charge ("cargo por trabajo"), before IVA. */
  fixed: number;
  /** Shipping, before IVA. */
  shipping: number;
  iva: number;
  total: number;
}

/** From a label quote (subtotal = items + fixed, rounded; IVA on top). */
export function partsFromQuote(quote: {
  subtotal: number;
  fixedMxn: number;
  iva: number;
  total: number;
}): PriceParts {
  // Rounded first, so the rows always add up to the total in centavos.
  const fixed = round2(quote.fixedMxn);
  return {
    items: round2(quote.subtotal - fixed),
    fixed,
    shipping: 0,
    iva: quote.iva,
    total: quote.total,
  };
}

/** From a price with IVA included (Tienda products): IVA taken back out. */
export function partsFromGross(total: number): PriceParts {
  const iva = round2(total - total / (1 + IVA_RATE));
  return { items: round2(total - iva), fixed: 0, shipping: 0, iva, total };
}

/** Several lines' parts, each times its quantity. */
export function sumParts(
  lines: { parts: PriceParts; quantity: number }[],
): PriceParts {
  const sum = (key: keyof PriceParts) =>
    round2(lines.reduce((s, l) => s + l.parts[key] * l.quantity, 0));
  return {
    items: sum("items"),
    fixed: sum("fixed"),
    shipping: sum("shipping"),
    iva: sum("iva"),
    total: sum("total"),
  };
}

/** Adds a shipping price with IVA included, split into Envío and its IVA. */
export function partsWithShipping(
  parts: PriceParts,
  shippingGrossMxn: number,
): PriceParts {
  if (shippingGrossMxn <= 0) return parts;
  const shipping = round2(shippingGrossMxn / (1 + IVA_RATE));
  return {
    ...parts,
    shipping: round2(parts.shipping + shipping),
    iva: round2(parts.iva + shippingGrossMxn - shipping),
    total: round2(parts.total + shippingGrossMxn),
  };
}
