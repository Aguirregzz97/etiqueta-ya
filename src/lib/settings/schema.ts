// What the owner can change from /admin/ajustes. Pure. The defaults apply
// until a version is saved (and fill fields an older version lacks).
import { z } from "zod";
import {
  LABEL_GAP_IN,
  PRINTABLE_IN,
  SHEET_IN,
} from "@/lib/configurator/sheet-layout";
import {
  LASER_FORMATS,
  LETTER_IN,
  leftoverMarginsIn,
  runsOffSheet,
  type LaserFormatId,
} from "@/lib/laser/formats";

export interface ProfitRates {
  /** Fraction of the sale price kept as profit (0.34). */
  utilidad: number;
  /** Fraction of the sale price paid to the agent (0.08). */
  comision: number;
}

export interface LaserLayout {
  marginTopIn: number;
  marginLeftIn: number;
  gapXIn: number;
  gapYIn: number;
}

/** A per-job charge plus a per-sheet cost, for small orders. */
export interface SheetPricing {
  /** Charged once per job, MXN before IVA (no utilidad or comisión). */
  fixedMxn: number;
  /** Cost of one printed sheet, USD (utilidad and comisión go on top). */
  sheetUsd: number;
}

export interface DigitalSettings extends ProfitRates {
  /** Charged once per job, MXN before IVA (no utilidad or comisión). */
  fixedMxn: number;
  /**
   * A line whose labels reach this (MXN before IVA, without the charge)
   * pays no job charge; 0 = always charged.
   */
  waiveFixedFromMxn: number;
  /** Fewest planillas a job prints. */
  minSheets: number;
  /** Tabloid edge → printable area, left and right. */
  sheetMarginXIn: number;
  /** Tabloid edge → printable area, top and bottom. */
  sheetMarginYIn: number;
  /** Space between nested labels, millimetres. */
  labelGapMm: number;
  /** Artwork past the cut line in the print file, millimetres (≤ half the gap). */
  bleedMm: number;
  /**
   * Least space between a registration mark's edge and any ink (a label's
   * cut plus half the gap, its widest bleed), millimetres: closer labels
   * are left out of the planilla, so the cutter's sensor doesn't take a
   * dark design for the mark. 0 = off.
   */
  markClearanceMm: number;
  /**
   * Not a setting: `digitalForLine` sets it for order lines paid before the
   * planilla was centered, so their files keep the old layout.
   */
  legacyLayout?: boolean;
}

export interface LaserSettings extends ProfitRates {
  /** Fewest sheets a job prints. */
  minSheets: number;
  /** Like DigitalSettings.waiveFixedFromMxn, for B/N and color alike. */
  waiveFixedFromMxn: number;
  bw: SheetPricing;
  color: SheetPricing;
  formats: Record<LaserFormatId, LaserLayout>;
}

/** One Tienda product's pricing: its own utilidad and comisión. */
export interface BlankSheetsSettings extends ProfitRates {
  /** Cost of one blank laser sheet, USD, the same for every format. */
  sheetUsd: number;
  /** Blank laser sheets per pack (what the cart sells). */
  packSheets: number;
}

/** One section per Tienda product (a product gets one when it's priced). */
export interface TiendaSettings {
  /** Hojas de etiquetas para tu impresora (/hojas-laser). */
  hojasLaser: BlankSheetsSettings;
}

export interface AvisosSettings {
  /** Who gets the new-order email; empty = ORDER_NOTIFY_EMAIL. */
  notifyEmails: string[];
}

/**
 * Carriers quoted through Envia (their Envia ids). Only Estafeta: one
 * company keeps pickups to one truck (and it has both Terrestre and Día
 * Siguiente, so Estándar and Express still work). Adding one back here
 * brings back its checkbox in Ajustes.
 */
export const SHIPPING_CARRIERS = ["estafeta"] as const;
export type ShippingCarrier = (typeof SHIPPING_CARRIERS)[number];

/** Box sizes, smallest first: each fits what the smaller ones fit. */
export const BOX_SIZES = ["small", "tabloid", "large"] as const;
export type BoxSize = (typeof BOX_SIZES)[number];

export interface ShippingBox {
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  /** Most contents it takes, kg. */
  maxKg: number;
}

export interface ShippingSettings {
  /** Added to each Envia quote (box, packing), MXN, IVA included. */
  extraMxn: number;
  /** Where packages leave from. */
  originPostalCode: string;
  /**
   * The sender on shipping labels (city and state come from the postal
   * code). Labels can't be made until name, phone, street, number and
   * colonia are filled in.
   */
  origin: {
    name: string;
    company: string;
    phone: string;
    email: string;
    street: string;
    number: string;
    district: string;
    reference: string;
  };
  /** Carriers to quote; at least one. */
  carriers: ShippingCarrier[];
  /**
   * Also quote services where we drop the box at a carrier branch (still
   * delivered to the customer's door); off = the carrier picks it up.
   */
  branchDropOff: boolean;
  /** Estimated weights, grams. */
  weights: {
    /** One printed digital-label planilla (11 × 17 in). */
    planillaG: number;
    /** One letter sheet, printed or blank (packs = sheets × this). */
    letterSheetG: number;
    rollG: number;
    printerG: number;
    ribbonG: number;
  };
  boxes: Record<BoxSize, ShippingBox>;
}

/** What an invoice line is, for the SAT: product/service key and unit key. */
export interface SatKeys {
  /** c_ClaveProdServ, 8 digits (e.g. 55121600 Etiquetas). */
  product: string;
  /** c_ClaveUnidad (e.g. H87 Pieza, E48 Servicio, XPK Paquete). */
  unit: string;
}

/** The invoice lines' SAT keys, per kind of line. */
export const INVOICE_LINE_KINDS = [
  "digital-label",
  "laser-label",
  "hojas-laser",
  "rollos-termicos",
  "ribbons",
  "impresoras",
  "software",
  "envio",
] as const;
export type InvoiceLineKind = (typeof INVOICE_LINE_KINDS)[number];

export interface InvoicingSettings {
  keys: Record<InvoiceLineKind, SatKeys>;
  /**
   * The first month ("2027-01") the app issues the factura global for;
   * "" = none yet (the accountant still does it). Months before it are
   * never issued, so no sale is declared twice.
   */
  globalFrom: string;
}

export interface Settings {
  digital: DigitalSettings;
  laser: LaserSettings;
  tienda: TiendaSettings;
  avisos: AvisosSettings;
  envio: ShippingSettings;
  facturacion: InvoicingSettings;
}

export const MAX_NOTIFY_EMAILS = 10;

export const DEFAULT_SETTINGS: Settings = {
  digital: {
    utilidad: 0.34,
    comision: 0.08,
    fixedMxn: 150,
    waiveFixedFromMxn: 1500,
    minSheets: 10,
    sheetMarginXIn: (SHEET_IN.width - PRINTABLE_IN.width) / 2,
    sheetMarginYIn: (SHEET_IN.height - PRINTABLE_IN.height) / 2,
    labelGapMm: Math.round(LABEL_GAP_IN * 25.4 * 1e6) / 1e6,
    bleedMm: 1,
    markClearanceMm: 5,
  },
  laser: {
    utilidad: 0,
    comision: 0.08,
    minSheets: 10,
    waiveFixedFromMxn: 1500,
    bw: { fixedMxn: 150, sheetUsd: 0.39 },
    color: { fixedMxn: 150, sheetUsd: 0.55 },
    formats: Object.fromEntries(
      LASER_FORMATS.map((f) => [
        f.id,
        {
          marginTopIn: f.marginTopIn,
          marginLeftIn: f.marginLeftIn,
          gapXIn: f.gapXIn,
          gapYIn: f.gapYIn,
        },
      ]),
    ) as Record<LaserFormatId, LaserLayout>,
  },
  tienda: {
    hojasLaser: {
      utilidad: 0,
      comision: 0.08,
      sheetUsd: 0.39,
      packSheets: 100,
    },
  },
  avisos: { notifyEmails: [] },
  // The SAT catalog's closest keys; the accountant confirms them.
  facturacion: {
    keys: {
      "digital-label": { product: "55121600", unit: "H87" },
      "laser-label": { product: "55121600", unit: "H87" },
      "hojas-laser": { product: "55121612", unit: "XPK" },
      "rollos-termicos": { product: "55121612", unit: "H87" },
      ribbons: { product: "44103112", unit: "H87" },
      impresoras: { product: "43212100", unit: "H87" },
      software: { product: "81112501", unit: "E48" },
      envio: { product: "78102203", unit: "E48" },
    },
    globalFrom: "",
  },
  envio: {
    extraMxn: 30,
    originPostalCode: "64000",
    origin: {
      name: "",
      company: "EtiquetaYa",
      phone: "",
      email: "",
      street: "",
      number: "",
      district: "",
      reference: "",
    },
    carriers: [...SHIPPING_CARRIERS],
    branchDropOff: false,
    weights: {
      planillaG: 20,
      letterSheetG: 12,
      rollG: 400,
      printerG: 2500,
      ribbonG: 200,
    },
    boxes: {
      small: { lengthCm: 30, widthCm: 23, heightCm: 5, maxKg: 1 },
      tabloid: { lengthCm: 46, widthCm: 31, heightCm: 10, maxKg: 5 },
      large: { lengthCm: 50, widthCm: 40, heightCm: 30, maxKg: 15 },
    },
  },
};

const PCT = "Debe estar entre 0 % y 90 %.";
const SUM = "Utilidad y comisión deben sumar menos de 100 %.";
const pct = z.number(PCT).min(0, PCT).max(0.9, PCT);
const inches = (max: number, message: string) =>
  z.number(message).min(0, message).max(max, message);

function ratesRule(r: ProfitRates, ctx: z.RefinementCtx) {
  if (r.utilidad + r.comision >= 1) {
    ctx.addIssue({ code: "custom", message: SUM, path: ["comision"] });
  }
}

const FIXED = "Debe estar entre $0 y $100,000.";
const CENTS = "Usa como máximo 2 decimales.";
const fixedMxn = z
  .number(FIXED)
  .min(0, FIXED)
  .max(100_000, FIXED)
  // Pesos and centavos: the price rows add up only in whole centavos.
  .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, CENTS);
const USD = "Debe ser mayor a 0 y hasta 1,000 USD.";
const sheetUsd = z.number(USD).gt(0, USD).max(1000, USD);
const count = (max: number) => {
  const message = `Debe ser un número entero entre 1 y ${max.toLocaleString("es-MX")}.`;
  return z.number(message).int(message).min(1, message).max(max, message);
};
const sheetPricing = z.object({ fixedMxn, sheetUsd });

const HALF = "Debe ser menor a la mitad de la hoja.";
const sheetMargin = (side: number) =>
  z
    .number(HALF)
    .min(0, "No puede ser negativo.")
    .refine((v) => v < side / 2, HALF);
const digital = z
  .object({
    utilidad: pct,
    comision: pct,
    fixedMxn,
    waiveFixedFromMxn: fixedMxn,
    minSheets: count(1000),
    sheetMarginXIn: sheetMargin(SHEET_IN.width),
    sheetMarginYIn: sheetMargin(SHEET_IN.height),
    labelGapMm: inches(25, "Debe estar entre 0 y 25 mm."),
    bleedMm: inches(12.5, "Debe estar entre 0 y 12.5 mm."),
    markClearanceMm: inches(30, "Debe estar entre 0 y 30 mm."),
  })
  .superRefine((value, ctx) => {
    ratesRule(value, ctx);
    // Neighbours share the gap: more bleed would print over the next label.
    if (value.bleedMm > value.labelGapMm / 2 + 1e-9) {
      ctx.addIssue({
        code: "custom",
        message: "El sangrado no puede pasar de la mitad de la separación.",
        path: ["bleedMm"],
      });
    }
  });

const LEN = "Debe estar entre 0 y 11 in.";
const layout = z.object({
  marginTopIn: inches(LETTER_IN.height, LEN),
  marginLeftIn: inches(LETTER_IN.height, LEN),
  gapXIn: inches(LETTER_IN.height, LEN),
  gapYIn: inches(LETTER_IN.height, LEN),
});

const laser = z
  .object({
    utilidad: pct,
    comision: pct,
    minSheets: count(1000),
    waiveFixedFromMxn: fixedMxn,
    bw: sheetPricing,
    color: sheetPricing,
    formats: z.object(
      Object.fromEntries(LASER_FORMATS.map((f) => [f.id, layout])) as Record<
        LaserFormatId,
        typeof layout
      >,
    ),
  })
  .superRefine((value, ctx) => {
    ratesRule(value, ctx);
    for (const f of LASER_FORMATS) {
      const left = leftoverMarginsIn({ ...f, ...value.formats[f.id] });
      // Mark every field that moves labels that way: the margin, and the gap
      // when there is more than one column (row).
      if (runsOffSheet(left.right)) {
        for (const key of f.cols > 1
          ? ["marginLeftIn", "gapXIn"]
          : ["marginLeftIn"]) {
          ctx.addIssue({
            code: "custom",
            message: "Las etiquetas se salen de la hoja a lo ancho.",
            path: ["formats", f.id, key],
          });
        }
      }
      if (runsOffSheet(left.bottom)) {
        for (const key of f.rows > 1
          ? ["marginTopIn", "gapYIn"]
          : ["marginTopIn"]) {
          ctx.addIssue({
            code: "custom",
            message: "Las etiquetas se salen de la hoja a lo alto.",
            path: ["formats", f.id, key],
          });
        }
      }
    }
  });

const EMAIL = "Escribe un correo válido.";
const avisos = z.object({
  notifyEmails: z
    .array(
      z
        .string()
        .trim()
        .toLowerCase()
        .min(1, "Escribe un correo o quita la fila.")
        .pipe(z.email(EMAIL)),
    )
    .max(MAX_NOTIFY_EMAILS, `Máximo ${MAX_NOTIFY_EMAILS} correos.`)
    .superRefine((emails, ctx) => {
      emails.forEach((email, i) => {
        if (emails.indexOf(email) !== i) {
          ctx.addIssue({
            code: "custom",
            message: "Este correo ya está en la lista.",
            path: [i],
          });
        }
      });
    }),
});

const SHIP = "Debe estar entre $0 y $10,000.";
const shipMxn = z
  .number(SHIP)
  .min(0, SHIP)
  .max(10_000, SHIP)
  .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, CENTS);
// At least 1 g: a product that weighs nothing would ship for free.
const GRAMS = "Debe estar entre 1 y 50,000 g.";
const grams = z.number(GRAMS).min(1, GRAMS).max(50_000, GRAMS);
const CM = "Debe estar entre 1 y 200 cm.";
const cm = z.number(CM).min(1, CM).max(200, CM);
const KG = "Debe estar entre 0.1 y 70 kg.";
const box = z.object({
  lengthCm: cm,
  widthCm: cm,
  heightCm: cm,
  maxKg: z.number(KG).min(0.1, KG).max(70, KG),
});
const envio = z.object({
  extraMxn: shipMxn,
  originPostalCode: z
    .string()
    .regex(/^\d{5}$/, "Escribe un código postal de 5 dígitos."),
  carriers: z.preprocess(
    // Versions saved with carriers no longer offered keep only the ones
    // that are (Estafeta when none is left).
    (v) => {
      if (!Array.isArray(v)) return v;
      const known = v.filter((c) =>
        (SHIPPING_CARRIERS as readonly unknown[]).includes(c),
      );
      return known.length > 0 ? known : [...SHIPPING_CARRIERS];
    },
    z
      .array(z.enum(SHIPPING_CARRIERS))
      .min(1, "Elige al menos una paquetería.")
      .refine((c) => new Set(c).size === c.length, "Paquetería repetida."),
  ),
  origin: z.object({
    name: z.string().trim().max(60, "Máximo 60 caracteres."),
    company: z.string().trim().max(60, "Máximo 60 caracteres."),
    phone: z
      .string()
      .trim()
      .regex(/^(\d{10})?$/, "Escribe 10 dígitos, sin espacios ni +52."),
    email: z.union([
      z.literal(""),
      z.string().trim().pipe(z.email("Escribe un correo válido.")),
    ]),
    street: z.string().trim().max(80, "Máximo 80 caracteres."),
    number: z.string().trim().max(20, "Máximo 20 caracteres."),
    district: z.string().trim().max(60, "Máximo 60 caracteres."),
    reference: z.string().trim().max(100, "Máximo 100 caracteres."),
  }),
  branchDropOff: z.boolean(),
  weights: z.object({
    planillaG: grams,
    letterSheetG: grams,
    rollG: grams,
    printerG: grams,
    ribbonG: grams,
  }),
  boxes: z
    .object({ small: box, tabloid: box, large: box })
    .superRefine((b, ctx) => {
      // A bigger box must take at least as much as the smaller one.
      if (b.tabloid.maxKg < b.small.maxKg)
        ctx.addIssue({
          code: "custom",
          message: "Debe aguantar al menos lo de la caja chica.",
          path: ["tabloid", "maxKg"],
        });
      if (b.large.maxKg < b.tabloid.maxKg)
        ctx.addIssue({
          code: "custom",
          message: "Debe aguantar al menos lo de la caja tabloide.",
          path: ["large", "maxKg"],
        });
    }),
});

const satKeys = z.object({
  product: z
    .string()
    .trim()
    .regex(/^\d{8}$/, "La clave de producto tiene 8 dígitos."),
  unit: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{1,3}$/, "La clave de unidad tiene hasta 3 caracteres."),
});
const facturacion = z.object({
  globalFrom: z
    .string()
    .trim()
    .regex(/^(\d{4}-(0[1-9]|1[0-2]))?$/, "Elige un mes."),
  keys: z.object(
    Object.fromEntries(INVOICE_LINE_KINDS.map((k) => [k, satKeys])) as Record<
      InvoiceLineKind,
      typeof satKeys
    >,
  ),
});

export const settingsSchema = z.object({
  digital,
  laser,
  tienda: z.object({
    hojasLaser: z
      .object({
        utilidad: pct,
        comision: pct,
        sheetUsd,
        packSheets: count(10_000),
      })
      .superRefine(ratesRule),
  }),
  avisos,
  envio,
  facturacion,
});

export function validateSettings(
  input: unknown,
):
  | { ok: true; settings: Settings }
  | { ok: false; errors: Record<string, string> } {
  const parsed = settingsSchema.safeParse(input);
  if (parsed.success) return { ok: true, settings: parsed.data };
  const errors: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path.join(".");
    errors[key] ??= issue.message;
  }
  return { ok: false, errors };
}

type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends unknown[]
    ? T[K]
    : T[K] extends object
      ? DeepPartial<T[K]>
      : T[K];
};

function merge<T>(base: T, over: DeepPartial<T> | undefined): T {
  if (over === undefined || over === null || typeof over !== "object")
    return base;
  const out = { ...base } as Record<string, unknown>;
  for (const [k, v] of Object.entries(over)) {
    const b = (base as Record<string, unknown>)[k];
    // Arrays (and anything that isn't a plain object) replace the default.
    const nested =
      b &&
      typeof b === "object" &&
      !Array.isArray(b) &&
      v &&
      typeof v === "object" &&
      !Array.isArray(v);
    out[k] = nested ? merge(b, v as DeepPartial<typeof b>) : v;
  }
  return out as T;
}

/**
 * A stored version over the defaults (or over `base`: a restore fills fields
 * an older version lacks with today's values), or null when today's rules
 * reject it.
 */
export function readStoredSettings(
  raw: unknown,
  base: Settings = DEFAULT_SETTINGS,
): Settings | null {
  if (!raw || typeof raw !== "object") return null;
  raw = upgradeTienda(raw as Record<string, unknown>);
  const merged = merge(base, raw as DeepPartial<Settings>);
  // Versions saved before the bleed existed: never let the new default make
  // them invalid (bleed ≤ half the gap), whatever gap they were saved with.
  const stored = (raw as { digital?: { bleedMm?: unknown } }).digital;
  if (stored?.bleedMm === undefined) {
    merged.digital = {
      ...merged.digital,
      bleedMm: Math.min(merged.digital.bleedMm, merged.digital.labelGapMm / 2),
    };
  }
  const result = validateSettings(merged);
  return result.ok ? result.settings : null;
}

/**
 * What gets stored: the settings plus, for one deploy, the old flat Tienda
 * fields, so an Instant Rollback to a build from before per-product
 * sections still reads the owner's sheet prices (it ignores `hojasLaser`).
 * Drop the extra fields once no older build can be rolled back to.
 */
export function storedSettings(settings: Settings): Record<string, unknown> {
  const h = settings.tienda.hojasLaser;
  return {
    ...settings,
    tienda: {
      ...settings.tienda,
      utilidad: h.utilidad,
      comision: h.comision,
      laserSheetUsd: h.sheetUsd,
      laserPackSheets: h.packSheets,
    },
  };
}

/**
 * Versions saved before per-product Tienda sections kept one flat utilidad,
 * comisión, sheet cost and pack size: they belong to the sheets now.
 */
function upgradeTienda(raw: Record<string, unknown>): Record<string, unknown> {
  const t = raw.tienda;
  if (!t || typeof t !== "object" || "hojasLaser" in t) return raw;
  const old = t as Record<string, unknown>;
  const hojasLaser: Record<string, unknown> = {};
  if ("utilidad" in old) hojasLaser.utilidad = old.utilidad;
  if ("comision" in old) hojasLaser.comision = old.comision;
  if ("laserSheetUsd" in old) hojasLaser.sheetUsd = old.laserSheetUsd;
  if ("laserPackSheets" in old) hojasLaser.packSheets = old.laserPackSheets;
  return { ...raw, tienda: { hojasLaser } };
}

/** A stored version over the defaults; invalid data falls back to the defaults. */
export function parseStoredSettings(raw: unknown): Settings {
  const settings = readStoredSettings(raw);
  if (settings) return settings;
  console.error("settings: stored version is invalid, using defaults");
  return DEFAULT_SETTINGS;
}
