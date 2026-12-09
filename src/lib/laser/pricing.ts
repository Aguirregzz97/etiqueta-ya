// Printed laser label prices: one cost per sheet (the same for every format,
// black and white or color) plus a fixed charge per job, so small orders pay
// for their setup. All of it comes from the laser settings: sheet USD gets
// utilidad and comisión on top, the job charge is MXN as typed; IVA on both.
import { jobCharge } from "@/lib/pricing/job-charge";
import { FX_BUFFER, IVA_RATE } from "@/lib/configurator/pricing-config";
import { round2, saleUsd } from "@/lib/pricing/list-price";
import type { LaserSettings } from "@/lib/settings/schema";
import { findLaserFormat, type LaserFormatId } from "./formats";

export type LaserPrint = "bw" | "color";

function format(id: LaserFormatId) {
  const found = findLaserFormat(id);
  if (!found) throw new Error(`Unknown laser format: ${id}`);
  return found;
}

export interface LaserQuote {
  formatId: LaserFormatId;
  print: LaserPrint;
  perSheet: number;
  sheets: number;
  labelsDelivered: number;
  minimumSheets: number;
  /** The per-job charge applied, MXN before IVA (0 when waived). */
  fixedMxn: number;
  /** From this labels amount (MXN before IVA) there's no charge; null = off. */
  waiveFromMxn: number | null;
  /** The threshold removed the charge. */
  fixedWaived: boolean;
  subtotal: number;
  iva: number;
  total: number;
  unitPrice: number;
}

export function quoteLaserLabels(
  input: { formatId: LaserFormatId; print: LaserPrint; labels: number },
  mxnPerUsd: number,
  laser: LaserSettings,
): LaserQuote {
  const { perSheet } = format(input.formatId);
  const minimumSheets = laser.minSheets;
  const sheets = Math.max(
    minimumSheets,
    Math.ceil(Math.max(0, input.labels) / perSheet),
  );
  const labelsDelivered = sheets * perSheet;
  const { sheetUsd, fixedMxn } = laser[input.print];
  const rate = mxnPerUsd * (1 + FX_BUFFER);
  const job = jobCharge(round2(saleUsd(sheetUsd, laser) * sheets * rate), {
    fixedMxn,
    waiveFixedFromMxn: laser.waiveFixedFromMxn,
  });
  const subtotal = job.subtotal;
  const iva = round2(subtotal * IVA_RATE);
  const total = round2(subtotal + iva);
  return {
    formatId: input.formatId,
    print: input.print,
    perSheet,
    sheets,
    labelsDelivered,
    minimumSheets,
    fixedMxn: job.fixedMxn,
    waiveFromMxn: job.waiveFromMxn,
    fixedWaived: job.fixedWaived,
    subtotal,
    iva,
    total,
    // Not rounded: small labels cost fractions of a centavo-level price.
    unitPrice: total / labelsDelivered,
  };
}

/** Quick sheet amounts for the designer: the minimum, then common sizes. */
export function laserSheetPresets(minSheets: number): number[] {
  return [minSheets, ...[25, 50, 100, 250].filter((n) => n > minSheets)].slice(
    0,
    4,
  );
}
