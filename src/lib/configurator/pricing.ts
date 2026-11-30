import type { LabelConfig, MaterialId, Quantity } from "./types";

// Placeholder numbers: replace with real rates before launch.
export const IS_PLACEHOLDER_PRICING = true;

export const MATERIAL_RATES_MXN_PER_SQ_IN: Record<MaterialId, number> = {
  "coated-matte": 0.1,
  "coated-gloss": 0.11,
  "bopp-white": 0.16,
  "bopp-clear": 0.18,
  "bopp-metallic": 0.22,
};

export const LAMINATION_RATE_MXN_PER_SQ_IN = 0.04;

export const QUANTITY_DISCOUNTS: Record<Quantity, number> = {
  100: 0,
  250: 0.05,
  500: 0.1,
  1000: 0.2,
  2500: 0.3,
  5000: 0.4,
};

export const SETUP_FEE_MXN = 150;

export const IVA_RATE = 0.16;

export interface PriceBreakdown {
  unitPrice: number;
  subtotal: number;
  setupFee: number;
  iva: number;
  total: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function calculatePrice(
  config: Pick<
    LabelConfig,
    "material" | "finish" | "widthIn" | "heightIn" | "quantity"
  >,
): PriceBreakdown {
  const area = config.widthIn * config.heightIn;
  const unitBase = area * MATERIAL_RATES_MXN_PER_SQ_IN[config.material];
  const unitLamination =
    config.finish === "laminated" ? area * LAMINATION_RATE_MXN_PER_SQ_IN : 0;
  const discount = QUANTITY_DISCOUNTS[config.quantity];
  // Round each printed line before summing so the lines always add up to the total.
  const subtotal = round2(
    (unitBase + unitLamination) * config.quantity * (1 - discount),
  );
  const totalPreTax = subtotal + SETUP_FEE_MXN;
  const iva = round2(totalPreTax * IVA_RATE);
  const total = round2(totalPreTax + iva);

  return {
    unitPrice: round2(total / config.quantity),
    subtotal,
    setupFee: SETUP_FEE_MXN,
    iva,
    total,
  };
}
