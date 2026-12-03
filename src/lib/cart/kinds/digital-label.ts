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
import { isDesignPathname } from "@/lib/cart/design-files";
import { formatLength } from "@/lib/configurator/units";
import type { DesignFormat } from "@/lib/design-file/types";
import { MAX_THUMBNAIL_CHARS, type KindModule } from "../types";

/** The uploaded file, stored in the private Blob store under designs/. */
export interface DesignRef {
  pathname: string;
  fileName: string;
  format: DesignFormat;
  sizeBytes: number;
  widthPx?: number;
  heightPx?: number;
  /** Small data URL of the label as designed; made in the browser on add. */
  thumbnail?: string;
}

export type DigitalLabelConfig = LabelConfig & { design: DesignRef };

const designSchema = z.object({
  pathname: z.string().max(500).refine(isDesignPathname),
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
  thumbnail: z
    .string()
    .regex(/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/)
    .max(MAX_THUMBNAIL_CHARS)
    .optional(),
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
    const { design } = config;
    return {
      title: "Etiquetas digitales personalizadas",
      image: design.thumbnail
        ? { kind: "thumbnail", src: design.thumbnail }
        : {
            kind: "label-shape",
            shape: config.shape,
            widthIn: config.widthIn,
            heightIn: config.heightIn,
            badge: design.format.toUpperCase(),
          },
      details: [
        `${findChoice(MATERIALS, config.material).label} · ${findChoice(LAMINATES, config.laminate).label}`,
        `${findChoice(SHAPES, config.shape).label} · ${size}`,
        `${count(config.labels)} etiquetas`,
        `Archivo: ${config.design.fileName}`,
      ],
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
