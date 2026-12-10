// What an order weighs and which boxes it goes in, for the carriers'
// quotes (pure). Estimates from Ajustes → Envío: a weight per product unit
// and three box sizes; the order goes in the smallest box that fits both
// its biggest product and its weight, or several of the biggest box.
import type { DigitalLabelConfig } from "@/lib/cart/kinds/digital-label";
import type { CatalogConfig } from "@/lib/cart/kinds/catalog";
import type { LaserLabelConfig } from "@/lib/cart/kinds/laser-label";
import type { ItemKind } from "@/lib/cart/types";
import { quoteOrder } from "@/lib/configurator/pricing";
import { quoteLaserLabels } from "@/lib/laser/pricing";
import { findLaserFormat } from "@/lib/laser/formats";
import type { LaserFormatId } from "@/lib/laser/formats";
import {
  BOX_SIZES,
  type BoxSize,
  type Settings,
  type ShippingSettings,
} from "@/lib/settings/schema";

export interface ShipLine {
  kind: ItemKind | string;
  config: unknown;
  quantity: number;
}

/** One box to quote. */
export interface Parcel {
  box: BoxSize;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  /** Contents, kg, rounded up to 0.1. */
  weightKg: number;
}

interface LineLoad {
  grams: number;
  /** The smallest box this product fits in. */
  needs: BoxSize;
}

const rank = (size: BoxSize) => BOX_SIZES.indexOf(size);

/** One line's weight and the box it needs; null when it ships nothing. */
export function lineLoad(line: ShipLine, settings: Settings): LineLoad | null {
  const w = settings.envio.weights;
  const qty = Math.max(0, line.quantity);
  switch (line.kind) {
    case "digital-label": {
      // Sheets only (the rate is irrelevant): 1 stands in for it.
      const q = quoteOrder(
        line.config as DigitalLabelConfig,
        1,
        settings.digital,
      );
      if (!q.fits) return null;
      return { grams: q.sheets * w.planillaG * qty, needs: "tabloid" };
    }
    case "laser-label": {
      const config = line.config as LaserLabelConfig;
      const format = findLaserFormat(config.formatId);
      if (!format) return null;
      const q = quoteLaserLabels(
        {
          formatId: format.id as LaserFormatId,
          print: config.print,
          labels: config.labels,
        },
        1,
        settings.laser,
      );
      return { grams: q.sheets * w.letterSheetG * qty, needs: "small" };
    }
    case "catalog": {
      const config = line.config as CatalogConfig;
      switch (config.slug) {
        case "hojas-laser": {
          const sheets =
            config.packSheets ?? settings.tienda.hojasLaser.packSheets;
          return { grams: sheets * w.letterSheetG * qty, needs: "small" };
        }
        case "rollos-termicos":
          return { grams: w.rollG * qty, needs: "tabloid" };
        case "impresoras":
          return { grams: w.printerG * qty, needs: "large" };
        case "ribbons":
          return { grams: w.ribbonG * qty, needs: "small" };
        default:
          // Software (a license) and anything unknown ship nothing.
          return null;
      }
    }
    default:
      return null;
  }
}

const kg = (grams: number) => Math.max(0.1, Math.ceil(grams / 100) / 10);

function parcel(box: BoxSize, env: ShippingSettings, grams: number): Parcel {
  const b = env.boxes[box];
  return {
    box,
    lengthCm: b.lengthCm,
    widthCm: b.widthCm,
    heightCm: b.heightCm,
    weightKg: kg(grams),
  };
}

/** The boxes for these lines; empty when nothing ships. */
export function parcelsFor(lines: ShipLine[], settings: Settings): Parcel[] {
  const loads = lines
    .map((l) => lineLoad(l, settings))
    // Only products that ship nothing (software) drop out, never by weight.
    .filter((l): l is LineLoad => l !== null);
  if (loads.length === 0) return [];
  const grams = loads.reduce((sum, l) => sum + l.grams, 0);
  const needs = Math.max(...loads.map((l) => rank(l.needs)));
  const env = settings.envio;
  const fits = BOX_SIZES.slice(needs).find(
    (size) => env.boxes[size].maxKg * 1000 >= grams,
  );
  if (fits) return [parcel(fits, env, grams)];
  // Too heavy for one box: as many large boxes as it takes, evenly filled.
  const n = Math.ceil(grams / (env.boxes.large.maxKg * 1000));
  return Array.from({ length: n }, () => parcel("large", env, grams / n));
}
