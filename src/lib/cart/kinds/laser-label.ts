import { labelKind } from "@/lib/label-kinds";
import { z } from "zod";
import { MAX_LABELS } from "@/lib/configurator/options";
import { FIT_AUTO_TEXT, FIT_LINE_TEXT } from "@/lib/laser/fit-text";
import {
  LASER_FORMAT_IDS,
  findLaserFormat,
  formatSize,
  type LaserFormatId,
} from "@/lib/laser/formats";
import type { FitMode } from "@/lib/laser/fit";
import { quoteLaserLabels, type LaserPrint } from "@/lib/laser/pricing";
import { partsFromQuote } from "@/lib/pricing/parts";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import type { KindModule, LineImage } from "../types";
import { designFileRefSchema, type DesignFileRef } from "./digital-label";

export interface LaserLabelConfig {
  /** Stored as any string so lines for retired formats still load. */
  formatId: string;
  print: LaserPrint;
  fit: FitMode;
  /**
   * The design had the label's shape, so no fit question was asked and it
   * fills the label (`effectiveFit`): described as "Ajustada a la etiqueta",
   * not as a crop the customer chose. Absent on older lines and on lines
   * where the customer picked.
   */
  fitAuto?: true;
  labels: number;
  design: DesignFileRef;
}

export const LASER_PRINT_TEXT: Record<LaserPrint, string> = {
  bw: "Blanco y negro",
  color: "A color",
};

const base = {
  print: z.enum(["bw", "color"] satisfies LaserPrint[]),
  fit: z.enum(["contain", "cover"] satisfies FitMode[]),
  fitAuto: z.literal(true).optional(),
  labels: z.number().int().min(1).max(MAX_LABELS),
  design: designFileRefSchema,
};

const count = (n: number) => n.toLocaleString("es-MX");

/** A custom label printed on laser sheets, with its uploaded design. */
export const laserLabelKind: KindModule<LaserLabelConfig> = {
  schema: z.object({ ...base, formatId: z.string().min(1).max(8) }),
  newSchema: z.object({ ...base, formatId: z.enum(LASER_FORMAT_IDS) }),
  describe(config, settings = DEFAULT_SETTINGS) {
    const format = findLaserFormat(config.formatId);
    const badge = config.design.format.toUpperCase();
    if (!format) {
      return {
        title: labelKind("laser").name,
        image: {
          kind: "label-shape",
          shape: "rectangle",
          widthIn: 2,
          heightIn: 1,
          badge,
        },
        details: [
          "Este formato ya no está disponible",
          `Archivo: ${config.design.fileName}`,
        ],
        editable: false,
        unavailable: true,
      };
    }
    const quote = quoteLaserLabels(
      {
        formatId: format.id as LaserFormatId,
        print: config.print,
        labels: config.labels,
      },
      1,
      // Counts only (the minimum sheets), not prices.
      settings.laser,
    );
    const image: LineImage = {
      kind: "label-art",
      designFileId: config.design.designFileId,
      shape: format.cornerRadiusIn > 0 ? "rounded" : "rectangle",
      material: "satin-gloss",
      widthIn: format.labelWidthIn,
      heightIn: format.labelHeightIn,
      badge,
    };
    return {
      title: labelKind("laser").name,
      image,
      details: [
        `${format.name} · ${formatSize(format.labelWidthIn, format.labelHeightIn)} · ${format.perSheet} por hoja`,
        `${LASER_PRINT_TEXT[config.print]} · ${config.fitAuto ? FIT_AUTO_TEXT : FIT_LINE_TEXT[config.fit]}`,
        `${count(quote.labelsDelivered)} etiquetas (${count(quote.sheets)} hojas)`,
        `Archivo: ${config.design.fileName}`,
      ],
      editable: true,
    };
  },
  price(config, ctx) {
    const format = findLaserFormat(config.formatId);
    if (!format) return null;
    return partsFromQuote(
      quoteLaserLabels(
        { formatId: format.id, print: config.print, labels: config.labels },
        ctx.mxnPerUsd,
        ctx.settings.laser,
      ),
    );
  },
  maxQuantity: 1,
  sameLine() {
    return false;
  },
};
