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
import {
  isDesignFilePathname,
  isDesignPathname,
} from "@/lib/cart/design-files";
import { formatLength } from "@/lib/configurator/units";
import { partsFromQuote } from "@/lib/pricing/parts";
import type { DesignFormat } from "@/lib/design-file/types";
import { MAX_THUMBNAIL_CHARS, type KindModule, type LineImage } from "../types";

/** A design_file row (new items). fileName/format avoid a lookup for the line text. */
export interface DesignFileRef {
  designFileId: string;
  fileName: string;
  format: DesignFormat;
}

/** Items added before design_file existed: the blob pathname and an inline thumbnail. */
export interface LegacyDesignRef {
  pathname: string;
  fileName: string;
  format: DesignFormat;
  sizeBytes: number;
  widthPx?: number;
  heightPx?: number;
  thumbnail?: string;
}

export type DesignRef = DesignFileRef | LegacyDesignRef;

export function isDesignFileRef(design: DesignRef): design is DesignFileRef {
  return "designFileId" in design;
}

const DESIGN_KINDS = new Set(["digital-label", "laser-label"]);

/** The design file a cart item uses, for server ownership checks. */
export function designFileIdOf(item: {
  kind: string;
  config: unknown;
}): string | null {
  if (!DESIGN_KINDS.has(item.kind)) return null;
  const design = (item.config as { design?: DesignRef }).design;
  return design && isDesignFileRef(design) ? design.designFileId : null;
}

export type DigitalLabelConfig = LabelConfig & { design: DesignRef };

const formatSchema = z.enum([
  "pdf",
  "ai",
  "png",
  "jpg",
  "svg",
  "cdr",
] satisfies DesignFormat[]);

export const designFileRefSchema = z.object({
  designFileId: z.uuid(),
  fileName: z.string().min(1).max(255),
  format: formatSchema,
});

const legacyDesignSchema = z.object({
  // Old pathnames carry Blob's random suffix; the new designs/<uuid>.<ext>
  // form belongs to a design_file row and must go through the ownership check.
  pathname: z
    .string()
    .max(500)
    .refine(isDesignPathname)
    .refine((pathname) => !isDesignFilePathname(pathname)),
  fileName: z.string().min(1).max(255),
  format: formatSchema,
  sizeBytes: z.number().int().positive().max(MAX_FILE_BYTES),
  widthPx: z.number().int().positive().optional(),
  heightPx: z.number().int().positive().optional(),
  thumbnail: z
    .string()
    .regex(/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/)
    .max(MAX_THUMBNAIL_CHARS)
    .optional(),
});

/** Stored items may still carry the legacy shape; new items never may. */
const storedDesignSchema = z.union([designFileRefSchema, legacyDesignSchema]);

const lengthIn = z.number().min(SIZE_LIMITS_IN.min).max(SIZE_LIMITS_IN.maxLong);

const count = (n: number) => n.toLocaleString("es-MX");

const labelFields = {
  material: z.enum(["satin-gloss", "bopp-white"] satisfies MaterialId[]),
  laminate: z.enum(["none", "gloss", "matte"] satisfies LaminateId[]),
  shape: z.enum(["rectangle", "rounded", "circle", "oval"] satisfies ShapeId[]),
  widthIn: lengthIn,
  heightIn: lengthIn,
  marginIn: z.number().min(0).max(1),
  unit: z.enum(["in", "cm"] satisfies Unit[]),
  labels: z.number().int().min(1).max(MAX_LABELS),
};

/** A custom label from the configurator, with its uploaded design. */
export const digitalLabelKind: KindModule<DigitalLabelConfig> = {
  schema: z.object({ ...labelFields, design: storedDesignSchema }),
  // New items must reference a design_file row (checked for ownership by the
  // cart actions); the legacy shape would bypass that.
  newSchema: z.object({ ...labelFields, design: designFileRefSchema }),
  describe(config) {
    const size = `${formatLength(config.widthIn, config.unit)} × ${formatLength(config.heightIn, config.unit)}`;
    const { design } = config;
    const image: LineImage = isDesignFileRef(design)
      ? {
          kind: "label-art",
          designFileId: design.designFileId,
          shape: config.shape,
          material: config.material,
          widthIn: config.widthIn,
          heightIn: config.heightIn,
          marginIn: config.marginIn,
          badge: design.format.toUpperCase(),
        }
      : design.thumbnail
        ? { kind: "thumbnail", src: design.thumbnail }
        : {
            kind: "label-shape",
            shape: config.shape,
            widthIn: config.widthIn,
            heightIn: config.heightIn,
            badge: design.format.toUpperCase(),
          };
    return {
      title: "Etiquetas digitales personalizadas",
      image,
      details: [
        `${findChoice(MATERIALS, config.material).label} · ${findChoice(LAMINATES, config.laminate).label}`,
        `${findChoice(SHAPES, config.shape).label} · ${size}`,
        `${count(config.labels)} etiquetas`,
        `Archivo: ${config.design.fileName}`,
      ],
      editable: isDesignFileRef(design),
    };
  },
  price(config, ctx) {
    const quote = quoteOrder(config, ctx.mxnPerUsd, ctx.settings.digital);
    return quote.fits ? partsFromQuote(quote) : null;
  },
  maxQuantity: 1,
  sameLine() {
    return false;
  },
};
