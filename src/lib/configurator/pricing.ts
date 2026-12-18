import { jobCharge, waiveThreshold } from "@/lib/pricing/job-charge";
import { type DigitalSettings, type ProfitRates } from "@/lib/settings/schema";
import { perimeterIn } from "./perimeter";
import { CUT, FX_BUFFER, IVA_RATE, SHEET_COST_USD } from "./pricing-config";
import {
  digitalSheetSpec,
  layoutSheet,
  type SheetLayout,
} from "./sheet-layout";
import type { LabelConfig, LaminateId, MaterialId } from "./types";

export interface Quote {
  fits: boolean;
  layout: SheetLayout;
  perSheet: number;
  sheets: number;
  labelsDelivered: number;
  /** Fewest planillas a job prints (from the settings). */
  minimumSheets: number;
  /** The per-job charge applied, MXN before IVA (0 when waived). */
  fixedMxn: number;
  /** From this labels amount (MXN before IVA) there's no charge; null = off. */
  waiveFromMxn: number | null;
  /** The threshold removed the charge. */
  fixedWaived: boolean;
  sheetPriceUsd: number;
  subtotal: number;
  iva: number;
  total: number;
  unitPrice: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export interface CutCost {
  minutes: number;
  laborUsd: number;
  cutMeters: number;
  bladeUsd: number;
  wasteUsd: number;
  totalUsd: number;
}

/** Workbook "Costos Corte" D12, step by step. USD per sheet. */
export function cutCost(perimeter: number, perSheet: number): CutCost {
  const minutes = (CUT.baseSeconds + CUT.secondsPerPiece * perSheet) / 60;
  const laborUsd = (minutes * CUT.laborUsdPerHour) / 60;
  const cutMeters = perimeter * perSheet * 0.0254;
  const bladeUsd = (CUT.bladeCostUsd / CUT.bladeLifeMeters) * cutMeters;
  const wasteUsd = (laborUsd + bladeUsd) * CUT.waste;
  return {
    minutes,
    laborUsd,
    cutMeters,
    bladeUsd,
    wasteUsd,
    totalUsd: laborUsd + bladeUsd + wasteUsd,
  };
}

/** Workbook "Costos Corte" D12: labor + blade wear, plus waste. USD per sheet. */
export function cutCostUsd(perimeter: number, perSheet: number): number {
  return cutCost(perimeter, perSheet).totalUsd;
}

export interface SheetCost {
  materialUsd: number;
  cut: CutCost;
  /** Material + cut. */
  costUsd: number;
  marginUsd: number;
  commissionUsd: number;
  /** Cost + margin + commission. */
  priceUsd: number;
}

/** Workbook "Cotizador Planillas" H2 → B22, step by step. USD per sheet. */
export function sheetCost(
  material: MaterialId,
  laminate: LaminateId,
  perimeter: number,
  perSheet: number,
  rates: ProfitRates,
): SheetCost {
  const materialUsd = SHEET_COST_USD[material][laminate];
  const cut = cutCost(perimeter, perSheet);
  const costUsd = materialUsd + cut.totalUsd;
  const priceUsd = costUsd / (1 - rates.utilidad - rates.comision);
  return {
    materialUsd,
    cut,
    costUsd,
    marginUsd: priceUsd * rates.utilidad,
    commissionUsd: priceUsd * rates.comision,
    priceUsd,
  };
}

/** Workbook "Cotizador Planillas" B22 (without its ROUNDUP): sale price per sheet, USD. */
export function sheetPriceUsd(
  material: MaterialId,
  laminate: LaminateId,
  perimeter: number,
  perSheet: number,
  rates: ProfitRates,
): number {
  return sheetCost(material, laminate, perimeter, perSheet, rates).priceUsd;
}

export function quoteOrder(
  config: Pick<
    LabelConfig,
    "material" | "laminate" | "shape" | "widthIn" | "heightIn" | "labels"
  >,
  mxnPerUsd: number,
  digital: DigitalSettings,
): Quote {
  const layout = layoutSheet(
    config.widthIn,
    config.heightIn,
    digitalSheetSpec(digital, config.shape),
  );
  const { perSheet } = layout;
  if (perSheet === 0) {
    return {
      fits: false,
      layout,
      perSheet: 0,
      sheets: 0,
      labelsDelivered: 0,
      minimumSheets: digital.minSheets,
      fixedMxn: digital.fixedMxn,
      waiveFromMxn: waiveThreshold(digital.waiveFixedFromMxn),
      fixedWaived: false,
      sheetPriceUsd: 0,
      subtotal: 0,
      iva: 0,
      total: 0,
      unitPrice: 0,
    };
  }
  const needed = Math.ceil(config.labels / perSheet);
  const sheets = Math.max(digital.minSheets, needed);
  const labelsDelivered = sheets * perSheet;
  const price = sheetPriceUsd(
    config.material,
    config.laminate,
    perimeterIn(config.shape, config.widthIn, config.heightIn),
    perSheet,
    digital,
  );
  const rate = mxnPerUsd * (1 + FX_BUFFER);
  // The per-job charge is MXN as typed: no utilidad, comisión or exchange.
  const job = jobCharge(round2(price * sheets * rate), digital);
  const subtotal = job.subtotal;
  const iva = round2(subtotal * IVA_RATE);
  const total = round2(subtotal + iva);
  return {
    fits: true,
    layout,
    perSheet,
    sheets,
    labelsDelivered,
    minimumSheets: digital.minSheets,
    fixedMxn: job.fixedMxn,
    waiveFromMxn: job.waiveFromMxn,
    fixedWaived: job.fixedWaived,
    sheetPriceUsd: price,
    subtotal,
    iva,
    total,
    unitPrice: round2(total / labelsDelivered),
  };
}
