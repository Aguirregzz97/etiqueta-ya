// What the owner can change from /admin/ajustes. Pure: the defaults are
// today's constants, so prices only move once a version is saved.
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

export interface DigitalSettings extends ProfitRates {
  /** Tabloid edge → printable area, left and right. */
  sheetMarginXIn: number;
  /** Tabloid edge → printable area, top and bottom. */
  sheetMarginYIn: number;
  /** Space between nested labels, millimetres. */
  labelGapMm: number;
}

export interface LaserSettings extends ProfitRates {
  formats: Record<LaserFormatId, LaserLayout>;
}

export type TiendaSettings = ProfitRates;

export interface AvisosSettings {
  /** Who gets the new-order email; empty = ORDER_NOTIFY_EMAIL. */
  notifyEmails: string[];
}

export interface Settings {
  digital: DigitalSettings;
  laser: LaserSettings;
  tienda: TiendaSettings;
  avisos: AvisosSettings;
}

export const MAX_NOTIFY_EMAILS = 10;

export const DEFAULT_SETTINGS: Settings = {
  digital: {
    utilidad: 0.34,
    comision: 0.08,
    sheetMarginXIn: (SHEET_IN.width - PRINTABLE_IN.width) / 2,
    sheetMarginYIn: (SHEET_IN.height - PRINTABLE_IN.height) / 2,
    labelGapMm: Math.round(LABEL_GAP_IN * 25.4 * 1e6) / 1e6,
  },
  laser: {
    utilidad: 0,
    comision: 0.08,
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
  tienda: { utilidad: 0, comision: 0.08 },
  avisos: { notifyEmails: [] },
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
    sheetMarginXIn: sheetMargin(SHEET_IN.width),
    sheetMarginYIn: sheetMargin(SHEET_IN.height),
    labelGapMm: inches(25, "Debe estar entre 0 y 25 mm."),
  })
  .superRefine(ratesRule);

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

export const settingsSchema = z.object({
  digital,
  laser,
  tienda: z.object({ utilidad: pct, comision: pct }).superRefine(ratesRule),
  avisos,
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

/** A stored version over the defaults, or null when today's rules reject it. */
export function readStoredSettings(raw: unknown): Settings | null {
  if (!raw || typeof raw !== "object") return null;
  const result = validateSettings(
    merge(DEFAULT_SETTINGS, raw as DeepPartial<Settings>),
  );
  return result.ok ? result.settings : null;
}

/** A stored version over the defaults; invalid data falls back to the defaults. */
export function parseStoredSettings(raw: unknown): Settings {
  const settings = readStoredSettings(raw);
  if (settings) return settings;
  console.error("settings: stored version is invalid, using defaults");
  return DEFAULT_SETTINGS;
}
