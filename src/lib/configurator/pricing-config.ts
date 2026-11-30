// Pricing constants. Values marked "workbook" come from the owner's
// "Cotizador Planillas CT - 30112026 Version 1.8.xlsm".
import type { LaminateId, MaterialId } from "./types";

/**
 * Material + laminate cost per tabloid sheet, USD.
 * Workbook "Costos Material": Papel Brillante = row 6 (C:E), BOPP FLX066314 = row 8 (C:E).
 */
export const SHEET_COST_USD: Record<MaterialId, Record<LaminateId, number>> = {
  "satin-gloss": {
    none: 0.653689041048226,
    gloss: 0.77225705408191025,
    matte: 0.79349056000191021,
  },
  "bopp-white": {
    none: 1.0400873099415207,
    gloss: 1.1586553229752048,
    matte: 1.179888828895205,
  },
};

/** Workbook "Costos Corte". */
export const CUT = {
  /** D4: minutes per sheet = (74.64 + 0.4765 × pieces) / 60 (measured seconds). */
  baseSeconds: 74.64,
  secondsPerPiece: 0.4765,
  /** D5: labor, USD/hour (linked from the external "Costos 1" workbook; cached value). */
  laborUsdPerHour: 4.6052631578947372,
  /** D7: blade cost, USD. */
  bladeCostUsd: 10,
  /** D8: blade life, linear meters. */
  bladeLifeMeters: 15000,
  /** D6: waste. */
  waste: 0.1,
} as const;

/** Workbook "Cotizador Planillas" B8 (Utilidad CT) and B9 (Comision Agente). */
export const MARGIN = 0.34;
export const AGENT_COMMISSION = 0.08;

/** Workbook note "Pedido Minimo: 40 Planillas". */
export const MIN_SHEETS = 40;

export const IVA_RATE = 0.16;

/** Used when Banxico is unreachable or BANXICO_TOKEN is missing. */
export const FALLBACK_MXN_PER_USD = 19.75;

/** Safety margin on the exchange rate, since costs are in USD. */
export const FX_BUFFER = 0.02;
