// The per-job charge ("cargo por trabajo") and its waiver: a custom label
// line whose labels reach the threshold pays no charge. Pure.

const round2 = (n: number) => Math.round(n * 100) / 100;

/** The threshold, or null when it's off (0). */
export function waiveThreshold(waiveFixedFromMxn: number): number | null {
  return waiveFixedFromMxn > 0 ? waiveFixedFromMxn : null;
}

/**
 * `products`: the labels' amount, MXN before IVA, without the charge.
 * Returns the charge applied and the subtotal before IVA.
 */
export function jobCharge(
  products: number,
  settings: { fixedMxn: number; waiveFixedFromMxn: number },
): {
  fixedMxn: number;
  waiveFromMxn: number | null;
  fixedWaived: boolean;
  subtotal: number;
} {
  const waiveFromMxn = waiveThreshold(settings.waiveFixedFromMxn);
  const fixedWaived =
    waiveFromMxn !== null && settings.fixedMxn > 0 && products >= waiveFromMxn;
  const fixedMxn = fixedWaived ? 0 : settings.fixedMxn;
  return {
    fixedMxn,
    waiveFromMxn,
    fixedWaived,
    subtotal: round2(products + fixedMxn),
  };
}
