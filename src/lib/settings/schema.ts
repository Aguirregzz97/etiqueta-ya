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
}

export interface LaserSettings extends ProfitRates {
  /** Fewest sheets a job prints. */
  minSheets: number;
  bw: SheetPricing;
  color: SheetPricing;
  formats: Record<LaserFormatId, LaserLayout>;
}

export interface TiendaSettings extends ProfitRates {
  /** Cost of one blank laser sheet, USD, the same for every format. */
  laserSheetUsd: number;
  /** Blank laser sheets per pack (what the cart sells). */
  laserPackSheets: number;
}

export interface AvisosSettings {
  /** Who gets the new-order email; empty = ORDER_NOTIFY_EMAIL. */
  notifyEmails: string[];
}

export interface ShippingSettings {
  /** Flat shipping price anywhere in Mexico, MXN, IVA included. */
  flatMxn: number;
}

export interface Settings {
  digital: DigitalSettings;
  laser: LaserSettings;
  tienda: TiendaSettings;
  avisos: AvisosSettings;
  envio: ShippingSettings;
}

export const MAX_NOTIFY_EMAILS = 10;

export const DEFAULT_SETTINGS: Settings = {
  digital: {
    utilidad: 0.34,
    comision: 0.08,
    fixedMxn: 150,
    minSheets: 10,
    sheetMarginXIn: (SHEET_IN.width - PRINTABLE_IN.width) / 2,
    sheetMarginYIn: (SHEET_IN.height - PRINTABLE_IN.height) / 2,
    labelGapMm: Math.round(LABEL_GAP_IN * 25.4 * 1e6) / 1e6,
    bleedMm: 1,
  },
  laser: {
    utilidad: 0,
    comision: 0.08,
    minSheets: 10,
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
    utilidad: 0,
    comision: 0.08,
    laserSheetUsd: 0.39,
    laserPackSheets: 100,
  },
  avisos: { notifyEmails: [] },
  envio: { flatMxn: 150 },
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
    minSheets: count(1000),
    sheetMarginXIn: sheetMargin(SHEET_IN.width),
    sheetMarginYIn: sheetMargin(SHEET_IN.height),
    labelGapMm: inches(25, "Debe estar entre 0 y 25 mm."),
    bleedMm: inches(12.5, "Debe estar entre 0 y 12.5 mm."),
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
const envio = z.object({
  flatMxn: z
    .number(SHIP)
    .min(0, SHIP)
    .max(10_000, SHIP)
    .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, CENTS),
});

export const settingsSchema = z.object({
  digital,
  laser,
  tienda: z
    .object({
      utilidad: pct,
      comision: pct,
      laserSheetUsd: sheetUsd,
      laserPackSheets: count(10_000),
    })
    .superRefine(ratesRule),
  avisos,
  envio,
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

/** A stored version over the defaults; invalid data falls back to the defaults. */
export function parseStoredSettings(raw: unknown): Settings {
  const settings = readStoredSettings(raw);
  if (settings) return settings;
  console.error("settings: stored version is invalid, using defaults");
  return DEFAULT_SETTINGS;
}
