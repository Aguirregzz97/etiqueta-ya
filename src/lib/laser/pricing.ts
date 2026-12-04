// Laser label prices from the owner's 2026 lists (USD per 1,000 labels,
// before IVA): blank sheets and printed labels in black and white or color.
// Utilidad and comisión come from the laser settings.
import { FX_BUFFER, IVA_RATE } from "@/lib/configurator/pricing-config";
import { listPriceMxn, round2, saleUsd } from "@/lib/pricing/list-price";
import { DEFAULT_SETTINGS, type ProfitRates } from "@/lib/settings/schema";
import { findLaserFormat, type LaserFormatId } from "./formats";

export type LaserPrint = "bw" | "color";

export const LASER_LIST_USD_PER_1000: Record<
  LaserFormatId,
  { blank: number; bw: number; color: number }
> = {
  "1": { blank: 124.07, bw: 351, color: 567 },
  "2": { blank: 62.04, bw: 175.67, color: 283.63 },
  "30": { blank: 4.14, bw: 11.71, color: 18.91 },
  "50": { blank: 2.48, bw: 7.03, color: 11.35 },
  "80": { blank: 1.55, bw: 4.39, color: 7.09 },
};

/** Blank sheets are sold in packs (the owner's minimum order). */
export const BLANK_PACK_SHEETS = 250;

// TODO(owner): the lists say "Pedido mínimo 1 millar" for printed labels;
// capped at 100 sheets until the owner confirms what it means for carta and
// media carta (1 and 2 per sheet).
export const PRINTED_MIN_LABELS = 1000;
export const PRINTED_MIN_SHEETS_CAP = 100;

function format(id: LaserFormatId) {
  const found = findLaserFormat(id);
  if (!found) throw new Error(`Unknown laser format: ${id}`);
  return found;
}

/** List USD for one sheet. */
export function sheetListUsd(
  id: LaserFormatId,
  kind: "blank" | LaserPrint,
): number {
  return (LASER_LIST_USD_PER_1000[id][kind] * format(id).perSheet) / 1000;
}

/** List USD for a pack of blank sheets (before commission, FX and IVA). */
export function blankPackListUsd(id: LaserFormatId): number {
  return sheetListUsd(id, "blank") * BLANK_PACK_SHEETS;
}

export function minPrintedSheets(id: LaserFormatId): number {
  return Math.min(
    Math.ceil(PRINTED_MIN_LABELS / format(id).perSheet),
    PRINTED_MIN_SHEETS_CAP,
  );
}

export interface LaserQuote {
  formatId: LaserFormatId;
  print: LaserPrint;
  perSheet: number;
  sheets: number;
  labelsDelivered: number;
  minimumSheets: number;
  subtotal: number;
  iva: number;
  total: number;
  unitPrice: number;
  /** One printed sheet, MXN with IVA (for the print choice). */
  sheetPriceMxn: number;
}

export function quoteLaserLabels(
  input: { formatId: LaserFormatId; print: LaserPrint; labels: number },
  mxnPerUsd: number,
  laser: ProfitRates = DEFAULT_SETTINGS.laser,
): LaserQuote {
  const { perSheet } = format(input.formatId);
  const minimumSheets = minPrintedSheets(input.formatId);
  const sheets = Math.max(
    minimumSheets,
    Math.ceil(Math.max(0, input.labels) / perSheet),
  );
  const labelsDelivered = sheets * perSheet;
  const sheetUsd = sheetListUsd(input.formatId, input.print);
  const rate = mxnPerUsd * (1 + FX_BUFFER);
  const subtotal = round2(saleUsd(sheetUsd, laser) * sheets * rate);
  const iva = round2(subtotal * IVA_RATE);
  const total = round2(subtotal + iva);
  return {
    formatId: input.formatId,
    print: input.print,
    perSheet,
    sheets,
    labelsDelivered,
    minimumSheets,
    subtotal,
    iva,
    total,
    // Not rounded: small labels cost fractions of a centavo-level price.
    unitPrice: total / labelsDelivered,
    sheetPriceMxn: listPriceMxn(sheetUsd, mxnPerUsd, laser),
  };
}
