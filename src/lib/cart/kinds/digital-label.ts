import { z } from "zod";
import {
  LAMINATES,
  MATERIALS,
  MAX_FILE_BYTES,
  MAX_LABELS,
  SHAPES,
  SIZE_LIMITS_IN,
  findChoice,
} from "@/lib/configurator/options";
import { quoteOrder } from "@/lib/configurator/pricing";
import type {
  LabelConfig,
  LaminateId,
  MaterialId,
  ShapeId,
  Unit,
} from "@/lib/configurator/types";
import { formatLength } from "@/lib/configurator/units";
import type { DesignFormat } from "@/lib/design-file/types";
import type { KindModule } from "../types";

/** The uploaded file, stored in the private Blob store under designs/. */
export interface DesignRef {
  pathname: string;
  fileName: string;
  format: DesignFormat;
  sizeBytes: number;
  widthPx?: number;
  heightPx?: number;
}

export type DigitalLabelConfig = LabelConfig & { design: DesignRef };

const designSchema = z.object({
  pathname: z.string().startsWith("designs/").max(500),
  fileName: z.string().min(1).max(255),
  format: z.enum([
    "pdf",
    "ai",
    "png",
    "jpg",
    "svg",
    "cdr",
  ] satisfies DesignFormat[]),
  sizeBytes: z.number().int().positive().max(MAX_FILE_BYTES),
  widthPx: z.number().int().positive().optional(),
  heightPx: z.number().int().positive().optional(),
});

const lengthIn = z.number().min(SIZE_LIMITS_IN.min).max(SIZE_LIMITS_IN.maxLong);

const count = (n: number) => n.toLocaleString("es-MX");

/** A custom label from the configurator, with its uploaded design. */
export const digitalLabelKind: KindModule<DigitalLabelConfig> = {
  schema: z.object({
    material: z.enum(["satin-gloss", "bopp-white"] satisfies MaterialId[]),
    laminate: z.enum(["none", "gloss", "matte"] satisfies LaminateId[]),
    shape: z.enum([
      "rectangle",
      "rounded",
      "circle",
      "oval",
    ] satisfies ShapeId[]),
    widthIn: lengthIn,
    heightIn: lengthIn,
    marginIn: z.number().min(0).max(1),
    unit: z.enum(["in", "cm"] satisfies Unit[]),
    labels: z.number().int().min(1).max(MAX_LABELS),
    design: designSchema,
  }),
  describe(config) {
    const size = `${formatLength(config.widthIn, config.unit)} × ${formatLength(config.heightIn, config.unit)}`;
    return {
      title: "Etiquetas digitales personalizadas",
      details: [
        `${findChoice(MATERIALS, config.material).label} · ${findChoice(LAMINATES, config.laminate).label}`,
        `${findChoice(SHAPES, config.shape).label} · ${size}`,
        `${count(config.labels)} etiquetas`,
        `Archivo: ${config.design.fileName}`,
      ],
      href: "/etiquetas-digitales",
    };
  },
  price(config, ctx) {
    const quote = quoteOrder(config, ctx.mxnPerUsd);
    return quote.fits ? quote.total : null;
  },
  sameLine() {
    return false;
  },
};
