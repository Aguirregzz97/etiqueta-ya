import { perimeterIn } from "./perimeter";
import {
  AGENT_COMMISSION,
  CUT,
  FX_BUFFER,
  IVA_RATE,
  MARGIN,
  MIN_SHEETS,
  SHEET_COST_USD,
} from "./pricing-config";
import { layoutSheet, type SheetLayout } from "./sheet-layout";
import type { LabelConfig, LaminateId, MaterialId } from "./types";

export interface Quote {
  fits: boolean;
  layout: SheetLayout;
  perSheet: number;
  sheets: number;
  labelsDelivered: number;
  /** True when the requested labels need fewer than MIN_SHEETS sheets. */
  belowMinimum: boolean;
  sheetPriceUsd: number;
  subtotal: number;
  iva: number;
  total: number;
  unitPrice: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Workbook "Costos Corte" D12: labor + blade wear, plus waste. USD per sheet. */
export function cutCostUsd(perimeter: number, perSheet: number): number {
  const minutes = (CUT.baseSeconds + CUT.secondsPerPiece * perSheet) / 60;
  const labor = (minutes * CUT.laborUsdPerHour) / 60;
  const cutMeters = perimeter * perSheet * 0.0254;
  const blade = (CUT.bladeCostUsd / CUT.bladeLifeMeters) * cutMeters;
  return (labor + blade) * (1 + CUT.waste);
}

/** Workbook "Cotizador Planillas" B22 (without its ROUNDUP): sale price per sheet, USD. */
export function sheetPriceUsd(
  material: MaterialId,
  laminate: LaminateId,
  perimeter: number,
  perSheet: number,
): number {
  const cost =
    SHEET_COST_USD[material][laminate] + cutCostUsd(perimeter, perSheet);
  return cost / (1 - MARGIN - AGENT_COMMISSION);
}

export function quoteOrder(
  config: Pick<
    LabelConfig,
    "material" | "laminate" | "shape" | "widthIn" | "heightIn" | "labels"
  >,
  mxnPerUsd: number,
): Quote {
  const layout = layoutSheet(config.widthIn, config.heightIn);
  const { perSheet } = layout;
  if (perSheet === 0) {
    return {
      fits: false,
      layout,
      perSheet: 0,
      sheets: 0,
      labelsDelivered: 0,
      belowMinimum: false,
      sheetPriceUsd: 0,
      subtotal: 0,
      iva: 0,
      total: 0,
      unitPrice: 0,
    };
  }
  const needed = Math.ceil(config.labels / perSheet);
  const sheets = Math.max(MIN_SHEETS, needed);
  const labelsDelivered = sheets * perSheet;
  const price = sheetPriceUsd(
    config.material,
    config.laminate,
    perimeterIn(config.shape, config.widthIn, config.heightIn),
    perSheet,
  );
  const rate = mxnPerUsd * (1 + FX_BUFFER);
  // Round each printed line before summing so the lines add up to the total.
  const subtotal = round2(price * sheets * rate);
  const iva = round2(subtotal * IVA_RATE);
  const total = round2(subtotal + iva);
  return {
    fits: true,
    layout,
    perSheet,
    sheets,
    labelsDelivered,
    belowMinimum: needed < MIN_SHEETS,
    sheetPriceUsd: price,
    subtotal,
    iva,
    total,
    unitPrice: round2(total / labelsDelivered),
  };
}
