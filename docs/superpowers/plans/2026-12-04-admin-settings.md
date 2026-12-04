# Admin Settings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The owner edits utilidad, comisión and sheet spacing for digital labels, laser labels and the Tienda from `/admin/ajustes`, saved as versions with history and restore.

**Architecture:** A pure settings model (`src/lib/settings/schema.ts`) with defaults equal to today's constants. Pricing and layout functions take the relevant settings section as an argument. A `settings_version` table (append-only) stores saves. `getSettings()` reads the newest row once per request. Pages pass settings down next to the exchange rate. An owner-only admin page edits a draft and saves it through a server action.

**Tech Stack:** Next.js 16 App Router (server components, server actions), React 19, TypeScript, zod 4, Drizzle ORM on Neon (neon-http), Tailwind 4, shadcn/ui (base-ui), Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-04-admin-settings-design.md`

## Global Constraints

- With `DEFAULT_SETTINGS`, every price and every layout must equal today's results exactly (existing tests keep passing unchanged except for added arguments).
- Defaults: digital utilidad **0.34**, comisión **0.08**, planilla gap **2 mm**, sheet margins `(11 − 9.89763) / 2` and `(17 − 15.8937) / 2`; laser utilidad **0**, comisión **0.08**, format layouts = today's values in `LASER_FORMATS`; tienda utilidad **0**, comisión **0.08**.
- Price formula for every line: `cost ÷ (1 − utilidad − comisión)`.
- Percentages are stored as fractions; each is 0–0.9 and `utilidad + comisión < 1` per section. Lengths ≥ 0.
- Customer- and admin-facing copy is Spanish (Mexico); code, comments and commits are English.
- Only `owner` can save or restore; `staff` can view `/admin/ajustes` read-only; everyone else gets 404.
- IVA, FX buffer, fallback FX, minimums, material/cut costs, supplier list prices, label sizes and corner radii stay in code.
- Size limits of the digital configurator (`SIZE_LIMITS_IN`) stay based on the default printable area; a label that no longer fits after a margin change uses the existing "no cabe" handling (`quote.fits === false`).
- Laser label templates (`/api/laser/plantilla/[formato]`) draw one label, so sheet margins do not affect them. Decorative sheet thumbnails outside the laser designer (home card, Tienda cards, product page, cart line image) keep the default layout; the laser designer and the admin previews use the saved layout.
- Database tests and e2e tests run against the shared dev database: every row a test inserts must be deleted in `afterAll`, so the dev site's prices return to normal.
- Never `git add -A`; stage explicit paths. Never print `.env.local`.
- Commands: `pnpm test`, `pnpm test:db`, `pnpm test:e2e`, `pnpm lint`, `pnpm exec tsc --noEmit -p .`, `pnpm format`.

---

## File Structure

| File | Responsibility |
| --- | --- |
| `src/lib/settings/schema.ts` (new) | Settings types, `DEFAULT_SETTINGS`, zod schema with Spanish messages, `parseStoredSettings` |
| `src/lib/settings/diff.ts` (new) | `diffSettings(a, b)`: Spanish lines describing changes, for the history |
| `src/lib/db/settings-schema.ts` (new) | Drizzle table `settings_version` |
| `src/lib/settings/server.ts` (new) | `getSettings`, `listSettingsVersions`, `insertSettingsVersion` |
| `src/lib/settings/actions.ts` (new) | Server actions `saveSettings`, `restoreSettings` (owner only) |
| `src/lib/pricing/list-price.ts` | `saleUsd` / `listPriceMxn` take `ProfitRates` |
| `src/lib/configurator/sheet-layout.ts` | `SheetSpec`, `layoutSheet(w, h, spec)` |
| `src/lib/configurator/pricing.ts` | `sheetCost`, `sheetPriceUsd`, `quoteOrder` take `DigitalSettings` |
| `src/lib/laser/formats.ts` | `laserFormats(laser)` applies saved layouts |
| `src/lib/laser/pricing.ts` | `quoteLaserLabels(input, fx, laser)` |
| `src/lib/catalog/products.ts` | `variantPriceMxn` / `fromPrice` take `ProfitRates` |
| `src/lib/cart/types.ts` | `PriceContext.settings` |
| `src/app/admin/ajustes/page.tsx` (new) | Loads settings, history, role; renders the form |
| `src/components/admin/settings/*` (new) | Form, fields, tabs, previews, history |

---

### Task 1: Settings model and diff (pure)

**Files:**
- Create: `src/lib/settings/schema.ts`, `src/lib/settings/schema.test.ts`, `src/lib/settings/diff.ts`, `src/lib/settings/diff.test.ts`

**Interfaces:**
- Produces: types `ProfitRates`, `LaserLayout`, `DigitalSettings`, `LaserSettings`, `TiendaSettings`, `Settings`; `DEFAULT_SETTINGS: Settings`; `settingsSchema` (zod); `validateSettings(input: unknown): { ok: true; settings: Settings } | { ok: false; errors: Record<string, string> }` (keys are dotted paths like `"laser.formats.30.gapXIn"`); `parseStoredSettings(raw: unknown): Settings`; `diffSettings(before: Settings, after: Settings): string[]`.

- [ ] **Step 1: Write the failing tests**

`src/lib/settings/schema.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { PRINTABLE_IN, SHEET_IN } from "@/lib/configurator/sheet-layout";
import { LASER_FORMATS } from "@/lib/laser/formats";
import {
  DEFAULT_SETTINGS,
  parseStoredSettings,
  validateSettings,
  type Settings,
} from "./schema";

const clone = (s: Settings): Settings => structuredClone(s);

describe("DEFAULT_SETTINGS", () => {
  it("holds today's values", () => {
    expect(DEFAULT_SETTINGS.digital.utilidad).toBe(0.34);
    expect(DEFAULT_SETTINGS.digital.comision).toBe(0.08);
    expect(DEFAULT_SETTINGS.digital.labelGapMm).toBe(2);
    expect(SHEET_IN.width - 2 * DEFAULT_SETTINGS.digital.sheetMarginXIn).toBeCloseTo(PRINTABLE_IN.width, 9);
    expect(SHEET_IN.height - 2 * DEFAULT_SETTINGS.digital.sheetMarginYIn).toBeCloseTo(PRINTABLE_IN.height, 9);
    expect(DEFAULT_SETTINGS.laser).toMatchObject({ utilidad: 0, comision: 0.08 });
    expect(DEFAULT_SETTINGS.tienda).toEqual({ utilidad: 0, comision: 0.08 });
    for (const f of LASER_FORMATS) {
      expect(DEFAULT_SETTINGS.laser.formats[f.id]).toEqual({
        marginTopIn: f.marginTopIn,
        marginLeftIn: f.marginLeftIn,
        gapXIn: f.gapXIn,
        gapYIn: f.gapYIn,
      });
    }
  });
  it("is valid", () => {
    expect(validateSettings(DEFAULT_SETTINGS)).toEqual({ ok: true, settings: DEFAULT_SETTINGS });
  });
});

describe("validateSettings", () => {
  it("rejects percentages out of range and sums of 100 % or more", () => {
    const s = clone(DEFAULT_SETTINGS);
    s.digital.utilidad = 0.95;
    s.tienda = { utilidad: 0.5, comision: 0.5 };
    const r = validateSettings(s);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors["digital.utilidad"]).toBe("Debe estar entre 0 % y 90 %.");
    expect(r.errors["tienda.comision"]).toBe("Utilidad y comisión deben sumar menos de 100 %.");
  });
  it("rejects negative lengths and huge digital margins", () => {
    const s = clone(DEFAULT_SETTINGS);
    s.digital.labelGapMm = -1;
    s.digital.sheetMarginXIn = 5.5;
    const r = validateSettings(s);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors["digital.labelGapMm"]).toBe("Debe estar entre 0 y 25 mm.");
    expect(r.errors["digital.sheetMarginXIn"]).toBe("Debe ser menor a la mitad de la hoja.");
  });
  it("rejects a laser layout that leaves the letter sheet", () => {
    const s = clone(DEFAULT_SETTINGS);
    s.laser.formats["30"].gapXIn = 1;
    s.laser.formats["80"].marginTopIn = 2;
    const r = validateSettings(s);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors["laser.formats.30.gapXIn"]).toBe("Las etiquetas se salen de la hoja a lo ancho.");
    expect(r.errors["laser.formats.80.marginTopIn"]).toBe("Las etiquetas se salen de la hoja a lo alto.");
  });
  it("strips unknown fields", () => {
    const r = validateSettings({ ...DEFAULT_SETTINGS, extra: 1 });
    expect(r.ok && "extra" in r.settings).toBe(false);
  });
});

describe("parseStoredSettings", () => {
  it("fills missing fields from the defaults", () => {
    const stored = { digital: { utilidad: 0.3 } };
    const s = parseStoredSettings(stored);
    expect(s.digital.utilidad).toBe(0.3);
    expect(s.digital.comision).toBe(0.08);
    expect(s.laser).toEqual(DEFAULT_SETTINGS.laser);
  });
  it("falls back to the defaults for invalid data", () => {
    expect(parseStoredSettings({ digital: { utilidad: 5 } })).toEqual(DEFAULT_SETTINGS);
    expect(parseStoredSettings("junk")).toEqual(DEFAULT_SETTINGS);
  });
});
```

`src/lib/settings/diff.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, type Settings } from "./schema";
import { diffSettings } from "./diff";

describe("diffSettings", () => {
  it("lists nothing for equal settings", () => {
    expect(diffSettings(DEFAULT_SETTINGS, structuredClone(DEFAULT_SETTINGS))).toEqual([]);
  });
  it("describes each changed field in Spanish", () => {
    const after: Settings = structuredClone(DEFAULT_SETTINGS);
    after.laser.utilidad = 0.1;
    after.digital.labelGapMm = 3;
    after.laser.formats["30"].marginTopIn = 0.45;
    expect(diffSettings(DEFAULT_SETTINGS, after)).toEqual([
      "Digital · separación entre etiquetas 2 mm → 3 mm",
      "Láser · utilidad 0 % → 10 %",
      "Láser · 30 por hoja · margen superior 0.5″ → 0.45″",
    ]);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run src/lib/settings`
Expected: FAIL, cannot resolve `./schema` / `./diff`.

- [ ] **Step 3: Implement `src/lib/settings/schema.ts`**

```ts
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

export interface Settings {
  digital: DigitalSettings;
  laser: LaserSettings;
  tienda: TiendaSettings;
}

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
  z.number(HALF).min(0, "No puede ser negativo.").refine((v) => v < side / 2, HALF);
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

const EPS = 1e-9;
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
      const l = value.formats[f.id];
      // The error goes on the gap when the owner changed it, else on the margin.
      const d = DEFAULT_SETTINGS.laser.formats[f.id];
      const right =
        l.marginLeftIn + f.cols * f.labelWidthIn + (f.cols - 1) * l.gapXIn;
      const bottom =
        l.marginTopIn + f.rows * f.labelHeightIn + (f.rows - 1) * l.gapYIn;
      if (right > LETTER_IN.width + EPS) {
        ctx.addIssue({
          code: "custom",
          message: "Las etiquetas se salen de la hoja a lo ancho.",
          path: ["formats", f.id, l.gapXIn !== d.gapXIn ? "gapXIn" : "marginLeftIn"],
        });
      }
      if (bottom > LETTER_IN.height + EPS) {
        ctx.addIssue({
          code: "custom",
          message: "Las etiquetas se salen de la hoja a lo alto.",
          path: ["formats", f.id, l.gapYIn !== d.gapYIn ? "gapYIn" : "marginTopIn"],
        });
      }
    }
  });

export const settingsSchema = z.object({
  digital,
  laser,
  tienda: z
    .object({ utilidad: pct, comision: pct })
    .superRefine(ratesRule),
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

type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] };

function merge<T>(base: T, over: DeepPartial<T> | undefined): T {
  if (over === undefined || over === null || typeof over !== "object") return base;
  const out = { ...base } as Record<string, unknown>;
  for (const [k, v] of Object.entries(over)) {
    const b = (base as Record<string, unknown>)[k];
    out[k] =
      b && typeof b === "object" && v && typeof v === "object"
        ? merge(b, v as DeepPartial<typeof b>)
        : v;
  }
  return out as T;
}

/** A stored version over the defaults; invalid data falls back to the defaults. */
export function parseStoredSettings(raw: unknown): Settings {
  if (!raw || typeof raw !== "object") return DEFAULT_SETTINGS;
  const result = validateSettings(merge(DEFAULT_SETTINGS, raw as DeepPartial<Settings>));
  if (result.ok) return result.settings;
  console.error("settings: stored version is invalid, using defaults", result.errors);
  return DEFAULT_SETTINGS;
}
```

`DEFAULT_SETTINGS` is declared before the schema, so it is initialized when `superRefine` runs.

- [ ] **Step 4: Implement `src/lib/settings/diff.ts`**

```ts
// Spanish one-liners for the settings history ("Láser · utilidad 0 % → 10 %").
import { LASER_FORMATS } from "@/lib/laser/formats";
import type { Settings } from "./schema";

const pct = (n: number) => `${Number((n * 100).toFixed(2))} %`;
const inch = (n: number) => `${Number(n.toFixed(4))}″`;
const mm = (n: number) => `${Number(n.toFixed(2))} mm`;

type Field = { label: string; get: (s: Settings) => number; show: (n: number) => string };

const FIELDS: Field[] = [
  { label: "Digital · utilidad", get: (s) => s.digital.utilidad, show: pct },
  { label: "Digital · comisión", get: (s) => s.digital.comision, show: pct },
  { label: "Digital · margen de hoja izquierda/derecha", get: (s) => s.digital.sheetMarginXIn, show: inch },
  { label: "Digital · margen de hoja arriba/abajo", get: (s) => s.digital.sheetMarginYIn, show: inch },
  { label: "Digital · separación entre etiquetas", get: (s) => s.digital.labelGapMm, show: mm },
  { label: "Láser · utilidad", get: (s) => s.laser.utilidad, show: pct },
  { label: "Láser · comisión", get: (s) => s.laser.comision, show: pct },
  ...LASER_FORMATS.flatMap((f): Field[] => [
    { label: `Láser · ${f.perSheet} por hoja · margen superior`, get: (s) => s.laser.formats[f.id].marginTopIn, show: inch },
    { label: `Láser · ${f.perSheet} por hoja · margen izquierdo`, get: (s) => s.laser.formats[f.id].marginLeftIn, show: inch },
    { label: `Láser · ${f.perSheet} por hoja · separación entre columnas`, get: (s) => s.laser.formats[f.id].gapXIn, show: inch },
    { label: `Láser · ${f.perSheet} por hoja · separación entre filas`, get: (s) => s.laser.formats[f.id].gapYIn, show: inch },
  ]),
  { label: "Tienda · utilidad", get: (s) => s.tienda.utilidad, show: pct },
  { label: "Tienda · comisión", get: (s) => s.tienda.comision, show: pct },
];

export function diffSettings(before: Settings, after: Settings): string[] {
  return FIELDS.filter((f) => f.get(before) !== f.get(after)).map(
    (f) => `${f.label} ${f.show(f.get(before))} → ${f.show(f.get(after))}`,
  );
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `pnpm vitest run src/lib/settings`
Expected: PASS. Then `pnpm exec tsc --noEmit -p .` and `pnpm lint` clean.

- [ ] **Step 6: Commit**

```bash
pnpm exec prettier --write src/lib/settings
git add src/lib/settings/schema.ts src/lib/settings/schema.test.ts src/lib/settings/diff.ts src/lib/settings/diff.test.ts
git commit -m "feat(settings): settings model with defaults, validation and diff"
```

---

### Task 2: Pricing and layout take settings (pure, defaults keep callers compiling)

**Files:**
- Modify: `src/lib/pricing/list-price.ts`, `src/lib/configurator/sheet-layout.ts`, `src/lib/configurator/pricing.ts`, `src/lib/configurator/pricing-config.ts`, `src/lib/laser/formats.ts`, `src/lib/laser/pricing.ts`, `src/lib/catalog/products.ts`, `src/components/configurator/cost-breakdown.tsx`
- Test: `src/lib/pricing/list-price.test.ts` (create if missing), `src/lib/configurator/pricing.test.ts`, `src/lib/configurator/sheet-layout.test.ts`, `src/lib/laser/pricing.test.ts`, `src/lib/laser/formats.test.ts`, `src/lib/catalog/products.test.ts`

**Interfaces:**
- Consumes: `ProfitRates`, `DigitalSettings`, `LaserSettings`, `DEFAULT_SETTINGS` from Task 1.
- Produces:
  - `saleUsd(listUsd: number, rates: ProfitRates): number`; `listPriceMxn(listUsd: number, mxnPerUsd: number, rates: ProfitRates): number`
  - `interface SheetSpec { printable: { width: number; height: number }; gapIn: number }`; `DEFAULT_SHEET_SPEC: SheetSpec`; `digitalSheetSpec(d: DigitalSettings): SheetSpec`; `layoutSheet(widthIn, heightIn, spec: SheetSpec = DEFAULT_SHEET_SPEC)`
  - `sheetCost(material, laminate, perimeter, perSheet, rates: ProfitRates)`; `sheetPriceUsd(..., rates: ProfitRates)`; `quoteOrder(config, mxnPerUsd, digital: DigitalSettings = DEFAULT_SETTINGS.digital)`
  - `laserFormats(laser: Pick<LaserSettings, "formats">): readonly LaserFormat[]`
  - `quoteLaserLabels(input, mxnPerUsd, laser: ProfitRates = DEFAULT_SETTINGS.laser)`
  - `variantPriceMxn(variant, mxnPerUsd, tienda: ProfitRates = DEFAULT_SETTINGS.tienda)`; `fromPrice(product, mxnPerUsd, tienda: ProfitRates = DEFAULT_SETTINGS.tienda)`
  - Removed: `MARGIN`, `AGENT_COMMISSION` from `pricing-config.ts`.

Circular-import rule: `src/lib/settings/schema.ts` imports `sheet-layout.ts` and `laser/formats.ts`, so those two files must import **only types** from `@/lib/settings/schema` (`import type`). `pricing.ts` files may import values (`DEFAULT_SETTINGS`).

- [ ] **Step 1: Write the failing tests** (add to the existing test files)

`src/lib/pricing/list-price.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { listPriceMxn, saleUsd } from "./list-price";

describe("list price", () => {
  it("adds utilidad and comisión as shares of the sale price", () => {
    expect(saleUsd(92, { utilidad: 0, comision: 0.08 })).toBeCloseTo(100, 9);
    expect(saleUsd(58, { utilidad: 0.34, comision: 0.08 })).toBeCloseTo(100, 9);
  });
  it("converts to MXN with buffer and IVA", () => {
    expect(listPriceMxn(92, 20, { utilidad: 0, comision: 0.08 })).toBe(2366.4);
  });
});
```

(100 USD × 20 × 1.02 × 1.16 = 2366.40.)

`src/lib/configurator/sheet-layout.test.ts` (add):

```ts
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import { DEFAULT_SHEET_SPEC, digitalSheetSpec } from "./sheet-layout";

it("the default settings give exactly the workbook's sheet", () => {
  expect(digitalSheetSpec(DEFAULT_SETTINGS.digital)).toEqual(DEFAULT_SHEET_SPEC);
  expect(DEFAULT_SHEET_SPEC).toEqual({ printable: PRINTABLE_IN, gapIn: LABEL_GAP_IN });
});

it("bigger margins or gaps fit fewer labels", () => {
  const base = layoutSheet(2, 2).perSheet;
  const wide = digitalSheetSpec({ ...DEFAULT_SETTINGS.digital, sheetMarginXIn: 1.5 });
  const gap = digitalSheetSpec({ ...DEFAULT_SETTINGS.digital, labelGapMm: 10 });
  expect(layoutSheet(2, 2, wide).perSheet).toBeLessThan(base);
  expect(layoutSheet(2, 2, gap).perSheet).toBeLessThan(base);
});
```

`src/lib/configurator/pricing.test.ts` (add):

```ts
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";

it("defaults to today's settings and follows a new utilidad", () => {
  const config = { material: "bopp-white", laminate: "matte", shape: "rectangle", widthIn: 3, heightIn: 2, labels: 1000 } as const;
  const today = quoteOrder(config, 20);
  expect(quoteOrder(config, 20, DEFAULT_SETTINGS.digital)).toEqual(today);
  const more = quoteOrder(config, 20, { ...DEFAULT_SETTINGS.digital, utilidad: 0.5 });
  // price ∝ 1 / (1 − utilidad − comisión): 0.58 / 0.42
  expect(more.sheetPriceUsd / today.sheetPriceUsd).toBeCloseTo(0.58 / 0.42, 9);
});
```

`src/lib/laser/pricing.test.ts` (add):

```ts
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";

it("adds laser utilidad on top of the commission", () => {
  const input = { formatId: "50", print: "color", labels: 1000 } as const;
  const today = quoteLaserLabels(input, 20);
  expect(quoteLaserLabels(input, 20, DEFAULT_SETTINGS.laser)).toEqual(today);
  const withProfit = quoteLaserLabels(input, 20, { utilidad: 0.1, comision: 0.08 });
  expect(withProfit.subtotal / today.subtotal).toBeCloseTo(0.92 / 0.82, 3);
});
```

`src/lib/laser/formats.test.ts` (add):

```ts
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import { LASER_FORMATS, labelRects, laserFormats } from "./formats";

it("applies saved layouts and keeps the defaults unchanged", () => {
  expect(laserFormats(DEFAULT_SETTINGS.laser)).toEqual(LASER_FORMATS);
  const formats = structuredClone(DEFAULT_SETTINGS.laser.formats);
  formats["30"] = { marginTopIn: 0.4, marginLeftIn: 0.2, gapXIn: 0.1, gapYIn: 0.05 };
  const f30 = laserFormats({ formats }).find((f) => f.id === "30")!;
  expect(labelRects(f30)[1]).toMatchObject({ x: 0.2 + 2.625 + 0.1, y: 0.4 });
  expect(labelRects(f30)[3]).toMatchObject({ y: 0.4 + 1 + 0.05 });
});
```

`src/lib/catalog/products.test.ts` (add):

```ts
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";

it("prices Tienda variants with the Tienda settings", () => {
  const v = PRODUCTS[0].variants[0];
  expect(variantPriceMxn(v, 20, DEFAULT_SETTINGS.tienda)).toBe(variantPriceMxn(v, 20));
  expect(variantPriceMxn(v, 20, { utilidad: 0.2, comision: 0.08 })!).toBeGreaterThan(variantPriceMxn(v, 20)!);
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `pnpm vitest run src/lib/pricing src/lib/configurator src/lib/laser src/lib/catalog`
Expected: FAIL (missing exports / wrong arity).

- [ ] **Step 3: Implement**

`src/lib/pricing/list-price.ts`:

```ts
// From a USD list price to the MXN price a customer pays: utilidad and
// comisión as shares of the sale price (like the digital labels), the live
// exchange rate with its safety buffer, and IVA. Pure.
import { FX_BUFFER, IVA_RATE } from "@/lib/configurator/pricing-config";
import type { ProfitRates } from "@/lib/settings/schema";

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** List USD → sale USD (before IVA), including utilidad and comisión. */
export function saleUsd(listUsd: number, rates: ProfitRates): number {
  return listUsd / (1 - rates.utilidad - rates.comision);
}

/** List USD → MXN with IVA, rounded to centavos. */
export function listPriceMxn(listUsd: number, mxnPerUsd: number, rates: ProfitRates): number {
  return round2(saleUsd(listUsd, rates) * mxnPerUsd * (1 + FX_BUFFER) * (1 + IVA_RATE));
}
```

`src/lib/configurator/sheet-layout.ts`: add after `LABEL_GAP_IN`:

```ts
/** The printable area and gap a layout uses (from the digital settings). */
export interface SheetSpec {
  printable: { width: number; height: number };
  gapIn: number;
}

export const DEFAULT_SHEET_SPEC: SheetSpec = { printable: PRINTABLE_IN, gapIn: LABEL_GAP_IN };

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** Rounded to 1e-6 in so the defaults reproduce the workbook's numbers exactly. */
export function digitalSheetSpec(d: {
  sheetMarginXIn: number;
  sheetMarginYIn: number;
  labelGapMm: number;
}): SheetSpec {
  return {
    printable: {
      width: round6(SHEET_IN.width - 2 * d.sheetMarginXIn),
      height: round6(SHEET_IN.height - 2 * d.sheetMarginYIn),
    },
    gapIn: d.labelGapMm / 25.4,
  };
}
```

Then change `evaluate(option, widthIn, heightIn, gap)` to `evaluate(option, widthIn, heightIn, spec: SheetSpec)`: replace both uses of `PRINTABLE_IN` inside it with `spec.printable` and every `gap` with `spec.gapIn`. Change `layoutSheet`'s third parameter to `spec: SheetSpec = DEFAULT_SHEET_SPEC` and pass `spec` to `evaluate`. If an existing test calls `layoutSheet(w, h, someGap)`, change it to `layoutSheet(w, h, { printable: PRINTABLE_IN, gapIn: someGap })`. `digitalSheetSpec` takes a structural type (no import from settings) to keep the import graph acyclic.

`src/lib/configurator/pricing-config.ts`: delete the `MARGIN` and `AGENT_COMMISSION` exports and their comment; add a comment line where they were: `// Utilidad and comisión live in the admin settings (src/lib/settings).`

`src/lib/configurator/pricing.ts`:

```ts
import { DEFAULT_SETTINGS, type DigitalSettings, type ProfitRates } from "@/lib/settings/schema";
import { digitalSheetSpec, layoutSheet, type SheetLayout } from "./sheet-layout";
// remove AGENT_COMMISSION and MARGIN from the pricing-config import

export function sheetCost(material: MaterialId, laminate: LaminateId, perimeter: number, perSheet: number, rates: ProfitRates): SheetCost {
  const materialUsd = SHEET_COST_USD[material][laminate];
  const cut = cutCost(perimeter, perSheet);
  const costUsd = materialUsd + cut.totalUsd;
  const priceUsd = costUsd / (1 - rates.utilidad - rates.comision);
  return { materialUsd, cut, costUsd, marginUsd: priceUsd * rates.utilidad, commissionUsd: priceUsd * rates.comision, priceUsd };
}

export function sheetPriceUsd(material: MaterialId, laminate: LaminateId, perimeter: number, perSheet: number, rates: ProfitRates): number {
  return sheetCost(material, laminate, perimeter, perSheet, rates).priceUsd;
}

export function quoteOrder(config: ..., mxnPerUsd: number, digital: DigitalSettings = DEFAULT_SETTINGS.digital): Quote {
  const layout = layoutSheet(config.widthIn, config.heightIn, digitalSheetSpec(digital));
  // ...unchanged, except:
  const price = sheetPriceUsd(config.material, config.laminate, perimeterIn(config.shape, config.widthIn, config.heightIn), perSheet, digital);
```

`src/components/configurator/cost-breakdown.tsx`: drop `AGENT_COMMISSION` and `MARGIN` from the import; add a prop `digital: DigitalSettings` (default `DEFAULT_SETTINGS.digital`); pass `digital` as the last argument to `sheetCost(...)`; the two labels become `` `Utilidad CT ${pct(digital.utilidad)}` `` and `` `Comisión agente ${pct(digital.comision)}` ``.

`src/lib/laser/formats.ts` (add below `findLaserFormat`):

```ts
import type { LaserSettings } from "@/lib/settings/schema";

/** The formats with the sheet layout saved in the admin settings. */
export function laserFormats(laser: Pick<LaserSettings, "formats">): readonly LaserFormat[] {
  return LASER_FORMATS.map((f) => ({ ...f, ...laser.formats[f.id] }));
}
```

`src/lib/laser/pricing.ts`: `quoteLaserLabels(input, mxnPerUsd, laser: ProfitRates = DEFAULT_SETTINGS.laser)`; `subtotal = round2(saleUsd(sheetUsd, laser) * sheets * rate)`; `sheetPriceMxn: listPriceMxn(sheetUsd, mxnPerUsd, laser)`. Update the file's header comment to say utilidad and comisión come from the laser settings.

`src/lib/catalog/products.ts`: `variantPriceMxn(variant, mxnPerUsd, tienda: ProfitRates = DEFAULT_SETTINGS.tienda)` passes `tienda` to `listPriceMxn`; `fromPrice(product, mxnPerUsd, tienda: ProfitRates = DEFAULT_SETTINGS.tienda)` passes it through.

- [ ] **Step 4: Run everything**

Run: `pnpm test && pnpm exec tsc --noEmit -p . && pnpm lint`
Expected: all unit tests pass (the old ones unchanged in value), types and lint clean.

- [ ] **Step 5: Commit**

```bash
pnpm exec prettier --write src/lib src/components/configurator/cost-breakdown.tsx
git add src/lib/pricing/list-price.ts src/lib/pricing/list-price.test.ts src/lib/configurator/sheet-layout.ts src/lib/configurator/sheet-layout.test.ts src/lib/configurator/pricing.ts src/lib/configurator/pricing.test.ts src/lib/configurator/pricing-config.ts src/lib/laser/formats.ts src/lib/laser/formats.test.ts src/lib/laser/pricing.ts src/lib/laser/pricing.test.ts src/lib/catalog/products.ts src/lib/catalog/products.test.ts src/components/configurator/cost-breakdown.tsx
git commit -m "refactor(pricing): take utilidad, comisión and sheet spacing as settings"
```

---

### Task 3: Settings storage, reads and owner-only actions

**Files:**
- Create: `src/lib/db/settings-schema.ts`, `src/lib/settings/server.ts`, `src/lib/settings/actions.ts`, `src/lib/settings/server.db.test.ts`, migration in `drizzle/` (generated)
- Modify: `src/lib/db/schema.ts`, `src/lib/admin/staff.ts`, `e2e/fixtures/db.ts` (owner role for later e2e)

**Interfaces:**
- Consumes: `Settings`, `validateSettings`, `parseStoredSettings`, `DEFAULT_SETTINGS` (Task 1).
- Produces:
  - `getSettings(): Promise<{ version: number | null; settings: Settings }>` (React `cache`)
  - `interface SettingsVersion { id: number; createdAt: Date; createdByName: string | null; restoredFrom: number | null; settings: Settings }`
  - `listSettingsVersions(limit?: number): Promise<SettingsVersion[]>` newest first
  - `getSettingsVersion(id: number): Promise<Settings | null>`
  - `insertSettingsVersion(args: { settings: Settings; baseVersion: number | null; userId: string; restoredFrom?: number }): Promise<{ ok: true; id: number } | { ok: false; error: "stale" }>`
  - `getStaff()` now also returns `role: "staff" | "owner"`; new `isOwner(staff)`.
  - Server actions: `saveSettings(input: unknown, baseVersion: number | null): Promise<SaveSettingsResult>` and `restoreSettings(versionId: number, baseVersion: number | null): Promise<SaveSettingsResult>` where
    `type SaveSettingsResult = { ok: true; version: number } | { ok: false; error: "forbidden" | "stale" | "invalid" | "server"; errors?: Record<string, string> }`.

- [ ] **Step 1: Table**

`src/lib/db/settings-schema.ts`:

```ts
import { sql } from "drizzle-orm";
import { integer, jsonb, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth-schema";

/**
 * Admin settings, append-only: the newest row is in use. `base_version` is
 * the version the editor started from (0 for the first save); being unique,
 * two saves from the same starting point can't both land.
 */
export const settingsVersion = pgTable("settings_version", {
  id: serial("id").primaryKey(),
  data: jsonb("data").notNull(),
  baseVersion: integer("base_version").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(sql`now()`),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  restoredFrom: integer("restored_from"),
});
```

Append to `src/lib/db/schema.ts`:

```ts
// Admin settings versions (src/lib/settings).
export * from "./settings-schema";
```

Run: `pnpm db:generate` (creates `drizzle/0006_*.sql`; inspect it: one `CREATE TABLE "settings_version"` with the unique constraint and FK), then `pnpm db:migrate` (applies to the database in `.env.local`, the dev/staging branch).

- [ ] **Step 2: Write the failing DB test** `src/lib/settings/server.db.test.ts`

```ts
import { eq, inArray } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { getDb } from "@/lib/db";
import { settingsVersion, user } from "@/lib/db/schema";
import { DEFAULT_SETTINGS } from "./schema";
import { getSettings, insertSettingsVersion, listSettingsVersions } from "./server";

const hasDb = Boolean(process.env.DATABASE_URL);
const userId = crypto.randomUUID();
const inserted: number[] = [];

describe.skipIf(!hasDb)("settings versions (database)", () => {
  afterAll(async () => {
    if (inserted.length) await getDb().delete(settingsVersion).where(inArray(settingsVersion.id, inserted));
    await getDb().delete(user).where(eq(user.id, userId));
  });

  it("saves on top of the newest version, rejects stale saves, and restores", async () => {
    await getDb().insert(user).values({ id: userId, name: "Settings DB test", email: `${userId}@example.com` });
    const start = await getSettings();

    const changed = structuredClone(DEFAULT_SETTINGS);
    changed.laser.utilidad = 0.12;
    const first = await insertSettingsVersion({ settings: changed, baseVersion: start.version, userId });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    inserted.push(first.id);

    const stale = await insertSettingsVersion({ settings: DEFAULT_SETTINGS, baseVersion: start.version, userId });
    expect(stale).toEqual({ ok: false, error: "stale" });

    const history = await listSettingsVersions(5);
    expect(history[0]).toMatchObject({ id: first.id, createdByName: "Settings DB test" });
    expect(history[0].settings.laser.utilidad).toBe(0.12);

    const restored = await insertSettingsVersion({ settings: DEFAULT_SETTINGS, baseVersion: first.id, userId, restoredFrom: start.version ?? undefined });
    expect(restored.ok).toBe(true);
    if (restored.ok) inserted.push(restored.id);
  });
});
```

`getSettings` uses React `cache`, which only dedupes inside a React request; in Vitest it simply calls through, so the test reads fresh data.

Run: `pnpm test:db -- src/lib/settings`
Expected: FAIL (module `./server` missing).

- [ ] **Step 3: Implement `src/lib/settings/server.ts`**

```ts
import "server-only";
import { desc, eq } from "drizzle-orm";
import { cache } from "react";
import { getDb } from "@/lib/db";
import { settingsVersion, user } from "@/lib/db/schema";
import { DEFAULT_SETTINGS, parseStoredSettings, type Settings } from "./schema";

/** The settings in use: the newest version, or the defaults. Once per request. */
export const getSettings = cache(async (): Promise<{ version: number | null; settings: Settings }> => {
  try {
    const [row] = await getDb()
      .select({ id: settingsVersion.id, data: settingsVersion.data })
      .from(settingsVersion)
      .orderBy(desc(settingsVersion.id))
      .limit(1);
    return row ? { version: row.id, settings: parseStoredSettings(row.data) } : { version: null, settings: DEFAULT_SETTINGS };
  } catch (error) {
    // Pages must still render (e.g. builds without DATABASE_URL).
    console.error("settings: could not read, using defaults:", error);
    return { version: null, settings: DEFAULT_SETTINGS };
  }
});

export interface SettingsVersion {
  id: number;
  createdAt: Date;
  createdByName: string | null;
  restoredFrom: number | null;
  settings: Settings;
}

export async function listSettingsVersions(limit = 50): Promise<SettingsVersion[]> {
  const rows = await getDb()
    .select({
      id: settingsVersion.id,
      createdAt: settingsVersion.createdAt,
      createdByName: user.name,
      restoredFrom: settingsVersion.restoredFrom,
      data: settingsVersion.data,
    })
    .from(settingsVersion)
    .leftJoin(user, eq(user.id, settingsVersion.createdBy))
    .orderBy(desc(settingsVersion.id))
    .limit(limit);
  return rows.map(({ data, ...r }) => ({ ...r, settings: parseStoredSettings(data) }));
}

export async function getSettingsVersion(id: number): Promise<Settings | null> {
  const [row] = await getDb()
    .select({ data: settingsVersion.data })
    .from(settingsVersion)
    .where(eq(settingsVersion.id, id))
    .limit(1);
  return row ? parseStoredSettings(row.data) : null;
}

function isUniqueViolation(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
}

export async function insertSettingsVersion(args: {
  settings: Settings;
  baseVersion: number | null;
  userId: string;
  restoredFrom?: number;
}): Promise<{ ok: true; id: number } | { ok: false; error: "stale" }> {
  try {
    const [row] = await getDb()
      .insert(settingsVersion)
      .values({
        data: args.settings,
        baseVersion: args.baseVersion ?? 0,
        createdBy: args.userId,
        restoredFrom: args.restoredFrom ?? null,
      })
      .returning({ id: settingsVersion.id });
    return { ok: true, id: row.id };
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, error: "stale" };
    throw error;
  }
}
```

Why the unique `base_version` detects every stale save: each saved version records the version it started from, so every version except the newest already has a successor that used it as its base. Saving from any non-newest version (or from `null`/0 once a version exists) repeats a used `base_version` and hits the unique constraint.

- [ ] **Step 4: Owner role in `src/lib/admin/staff.ts`**

```ts
export async function getStaff(): Promise<{ userId: string; name: string; role: "staff" | "owner" } | null> {
  const session = await getSession();
  if (!session || !isStaffRole(session.user.role)) return null;
  return {
    userId: session.user.id,
    name: session.user.name,
    role: session.user.role === "owner" ? "owner" : "staff",
  };
}

export function isOwner(staff: { role: string } | null): boolean {
  return staff?.role === "owner";
}
```

- [ ] **Step 5: Server actions `src/lib/settings/actions.ts`**

```ts
"use server";

import { getStaff, isOwner } from "@/lib/admin/staff";
import { validateSettings } from "./schema";
import { getSettingsVersion, insertSettingsVersion } from "./server";

export type SaveSettingsResult =
  | { ok: true; version: number }
  | { ok: false; error: "forbidden" | "stale" | "invalid" | "server"; errors?: Record<string, string> };

export async function saveSettings(input: unknown, baseVersion: number | null): Promise<SaveSettingsResult> {
  const staff = await getStaff();
  if (!isOwner(staff)) return { ok: false, error: "forbidden" };
  const valid = validateSettings(input);
  if (!valid.ok) return { ok: false, error: "invalid", errors: valid.errors };
  try {
    const saved = await insertSettingsVersion({ settings: valid.settings, baseVersion, userId: staff!.userId });
    return saved.ok ? { ok: true, version: saved.id } : saved;
  } catch (error) {
    console.error("settings: save failed:", error);
    return { ok: false, error: "server" };
  }
}

export async function restoreSettings(versionId: number, baseVersion: number | null): Promise<SaveSettingsResult> {
  const staff = await getStaff();
  if (!isOwner(staff)) return { ok: false, error: "forbidden" };
  try {
    const target = await getSettingsVersion(versionId);
    if (!target) return { ok: false, error: "invalid" };
    const saved = await insertSettingsVersion({ settings: target, baseVersion, userId: staff!.userId, restoredFrom: versionId });
    return saved.ok ? { ok: true, version: saved.id } : saved;
  } catch (error) {
    console.error("settings: restore failed:", error);
    return { ok: false, error: "server" };
  }
}
```

- [ ] **Step 6: e2e fixture owner role**

In `e2e/fixtures/db.ts`, widen `signInAs`'s role parameter to `"customer" | "staff" | "owner"` (the SQL already inserts the given role). Add:

```ts
/** Deletes settings versions created by a test, newest first. */
export async function deleteSettingsVersions(ids: number[]) {
  if (ids.length === 0) return;
  await sql()`delete from settings_version where id = any(${ids})`;
}
```

- [ ] **Step 7: Run**

Run: `pnpm test:db -- src/lib/settings && pnpm test && pnpm exec tsc --noEmit -p . && pnpm lint`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
pnpm exec prettier --write src/lib/db src/lib/settings src/lib/admin e2e/fixtures
git add src/lib/db/settings-schema.ts src/lib/db/schema.ts drizzle src/lib/settings/server.ts src/lib/settings/actions.ts src/lib/settings/server.db.test.ts src/lib/admin/staff.ts e2e/fixtures/db.ts
git commit -m "feat(settings): versioned settings table, reads and owner-only actions"
```

---

### Task 4: Thread settings through the site

**Files:**
- Modify: `src/lib/cart/types.ts`, `src/lib/cart/kinds/digital-label.ts`, `src/lib/cart/kinds/laser-label.ts`, `src/lib/cart/kinds/catalog.ts`, `src/lib/orders/actions.ts`, `src/app/carrito/page.tsx`, `src/components/cart/cart-view.tsx`, `src/app/page.tsx`, `src/app/tienda/page.tsx`, `src/components/catalog/shop-card.tsx`, `src/components/catalog/product-route.tsx`, `src/components/catalog/product-page.tsx`, `src/app/etiquetas-digitales/page.tsx`, `src/components/configurator/configurator.tsx`, `src/components/configurator/use-configurator.ts`, `src/app/etiquetas-laser/page.tsx`, `src/components/laser/laser-designer.tsx`, `src/components/laser/format-picker.tsx`, plus any test that builds a `PriceContext` (`grep -rn "mxnPerUsd: 20" src`)
- Modify: `src/lib/configurator/pricing.ts`, `src/lib/laser/pricing.ts`, `src/lib/catalog/products.ts` (remove the default parameters added in Task 2)

**Interfaces:**
- Consumes: `getSettings()` (Task 3); `quoteOrder`, `quoteLaserLabels`, `variantPriceMxn`, `fromPrice`, `laserFormats` (Task 2).
- Produces: `PriceContext = { mxnPerUsd: number; settings: Settings }`; `LaserDesigner` prop `laser: LaserSettings`; `FormatPicker` prop `formats: readonly LaserFormat[]`; `Configurator` prop `digital: DigitalSettings`; `useConfigurator(mxnPerUsd, digital)`; `ShopCard` / `ProductPage` / `CartView` prop `settings` (`ShopCard` and `ProductPage` take `tienda: TiendaSettings`).

- [ ] **Step 1: Make the settings arguments required**

Remove the `= DEFAULT_SETTINGS.…` defaults from `quoteOrder`, `quoteLaserLabels`, `variantPriceMxn` and `fromPrice` (keep `layoutSheet`'s `DEFAULT_SHEET_SPEC` default: it is a pure layout helper also used for size limits). Run `pnpm exec tsc --noEmit -p .`: every error is a call site this task must update. Update unit tests that call these functions to pass `DEFAULT_SETTINGS.digital` / `.laser` / `.tienda`.

- [ ] **Step 2: Cart pricing**

`src/lib/cart/types.ts`:

```ts
import type { Settings } from "@/lib/settings/schema";

export interface PriceContext {
  mxnPerUsd: number;
  settings: Settings;
}
```

Kinds: `quoteOrder(config, ctx.mxnPerUsd, ctx.settings.digital)`; `quoteLaserLabels({...}, ctx.mxnPerUsd, ctx.settings.laser)`; `variantPriceMxn(found.variant, ctx.mxnPerUsd, ctx.settings.tienda)`. Tests that pass `{ mxnPerUsd: 20 }` become `{ mxnPerUsd: 20, settings: DEFAULT_SETTINGS }`.

`src/lib/orders/actions.ts`: fetch settings with the rate and pass them:

```ts
const [usable, fx, { settings }] = await Promise.all([
  usableDesignFileIds(designIds, who),
  getUsdMxnRate(),
  getSettings(),
]);
const { lines, problems } = buildOrderLines(items, { mxnPerUsd: fx.mxnPerUsd, settings }, usable);
```

`src/app/carrito/page.tsx`: `const { settings } = await getSettings();` next to the rate; pass `settings={settings}` to `CartView`; `CartView` adds `settings: Settings` to its props and builds `{ mxnPerUsd, settings }` where it builds the context today (line ~128).

- [ ] **Step 3: Tienda prices**

`src/app/page.tsx` and `src/app/tienda/page.tsx`: `const { settings } = await getSettings();` (in `Promise.all` with the rate where convenient) and `<ShopCard … tienda={settings.tienda} />`. `ShopCard` adds `tienda: TiendaSettings` and calls `fromPrice(product, mxnPerUsd, tienda)`. `ProductRoute` reads settings and passes `tienda={settings.tienda}`; `ProductPage` adds the prop and calls `variantPriceMxn(variant, mxnPerUsd, tienda)`.

- [ ] **Step 4: Digital configurator**

`src/app/etiquetas-digitales/page.tsx`: read settings, pass `digital={settings.digital}` to `Configurator`. `Configurator` adds `digital: DigitalSettings`, calls `useConfigurator(fx.mxnPerUsd, digital)`, and passes `digital` to `CostBreakdown`. `useConfigurator(mxnPerUsd: number, digital: DigitalSettings)` computes `quoteOrder(state.config, mxnPerUsd, digital)` with `[state.config, mxnPerUsd, digital]` as memo deps.

- [ ] **Step 5: Laser designer**

`src/app/etiquetas-laser/page.tsx`: read settings, pass `laser={settings.laser}`. `LaserDesigner` adds `laser: LaserSettings`:

```ts
const formats = useMemo(() => laserFormats(laser), [laser]);
const formatOf = useCallback(
  (id: string) => formats.find((f) => f.id === id) ?? formats.find((f) => f.id === "30")!,
  [formats],
);
```

Replace the module-level helper that wraps `findLaserFormat` (line ~82) with `formatOf`, so every `format` used for drawing (`SheetArt`, the "Hoja" view) comes from `formats`. Every `quoteLaserLabels(..., mxnPerUsd)` call gets `laser` as third argument. Pass `formats={formats}` to `FormatPicker`, which maps over `formats` instead of `LASER_FORMATS` (keep `bestFormatId(ratio)` as is: it only uses sizes). Keep whatever fallback the current helper uses if it differs from "30"; read it first and preserve its behaviour.

- [ ] **Step 6: Verify**

Run: `pnpm test && pnpm exec tsc --noEmit -p . && pnpm lint && pnpm build`
Then the e2e specs that price things, against the running dev server (do not start or stop it): `pnpm playwright test e2e/laser.spec.ts e2e/cart.spec.ts e2e/configurator.spec.ts e2e/site.spec.ts e2e/home.spec.ts --project=chromium`
Expected: all pass; prices unchanged because no version is saved (or the saved version equals the defaults).

- [ ] **Step 7: Commit**

```bash
pnpm exec prettier --write src
git add <every file listed under Files for this task, plus the tests you updated>
git commit -m "feat(settings): price and lay out labels with the saved settings"
```

---

### Task 5: Admin settings page

**Files:**
- Create: `src/app/admin/ajustes/page.tsx`, `src/components/admin/settings/settings-form.tsx`, `src/components/admin/settings/fields.tsx`, `src/components/admin/settings/digital-tab.tsx`, `src/components/admin/settings/laser-tab.tsx`, `src/components/admin/settings/tienda-tab.tsx`, `src/components/admin/settings/history-tab.tsx`, `src/components/ui/tabs.tsx` (shadcn)
- Modify: `src/components/site/user-menu.tsx`, `src/app/admin/pedidos/page.tsx`

**Interfaces:**
- Consumes: `getSettings`, `listSettingsVersions`, `SettingsVersion` (Task 3); `saveSettings`, `restoreSettings`, `SaveSettingsResult` (Task 3); `getStaff`, `isOwner`; `validateSettings`, `diffSettings`, `DEFAULT_SETTINGS`; `quoteOrder`, `quoteLaserLabels`, `variantPriceMxn`, `laserFormats`, `layoutSheet`, `digitalSheetSpec` (Task 2); `SheetPreview` (`src/components/configurator/sheet-preview.tsx`, props `config`, `asset`, `layout`, `showGuides`); `SheetArt` (`src/components/laser/label-preview.tsx`, props `asset`, `format`, `fit`, `className`, `testId`); `DEFAULT_CONFIG` from `src/lib/configurator/options.ts`; `PRODUCTS` from catalog.
- Produces: route `/admin/ajustes`. Test ids: `settings-tab-digital|laser|tienda|historial`, inputs labelled by visible Spanish labels, `settings-save`, `settings-discard`, `settings-status`, `settings-example-<section>`, `history-row`.

- [ ] **Step 1: Tabs primitive**

Run: `pnpm dlx shadcn@latest add tabs` (style `base-nova` is configured in `components.json`; it writes `src/components/ui/tabs.tsx` on `@base-ui/react`). Inspect the file; keep it as generated.

- [ ] **Step 2: Page `src/app/admin/ajustes/page.tsx`**

```tsx
import type { Metadata } from "next";
import Link from "next/link";
import { SettingsForm } from "@/components/admin/settings/settings-form";
import { getStaff, isOwner } from "@/lib/admin/staff";
import { getUsdMxnRate } from "@/lib/fx/banxico";
import { getSettings, listSettingsVersions } from "@/lib/settings/server";

export const metadata: Metadata = { title: "Ajustes · Panel · EtiquetaYa" };

export default async function AjustesPage() {
  const [staff, current, history, fx] = await Promise.all([
    getStaff(), // the admin layout already 404s non-staff
    getSettings(),
    listSettingsVersions(),
    getUsdMxnRate(),
  ]);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Ajustes</h1>
          <p className="text-muted-foreground text-sm">
            Utilidad, comisión y acomodo de etiquetas. Los cambios aplican a los precios nuevos; los pedidos pagados no cambian.
          </p>
        </div>
        <Link href="/admin/pedidos" className="text-sm font-medium underline-offset-4 hover:underline">
          Ver pedidos
        </Link>
      </div>
      <SettingsForm
        key={current.version ?? "default"}
        settings={current.settings}
        version={current.version}
        history={history}
        canEdit={isOwner(staff)}
        mxnPerUsd={fx.mxnPerUsd}
      />
    </div>
  );
}
```

`key` resets the draft when a new version loads after a save.

- [ ] **Step 3: Fields `src/components/admin/settings/fields.tsx`**

```tsx
"use client";

import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** A number input that edits `value` (stored) shown as `value * scale` with a unit. */
export function NumberField({
  label, value, onChange, unit, scale = 1, step = 0.01, error, disabled, hint,
}: {
  label: string; value: number; onChange: (v: number) => void; unit: string;
  scale?: number; step?: number; error?: string; disabled?: boolean; hint?: string;
}) {
  const id = useId();
  const shown = Number((value * scale).toFixed(6));
  const [text, setText] = useState(String(shown));
  const [lastShown, setLastShown] = useState(shown);
  if (shown !== lastShown) { setLastShown(shown); setText(String(shown)); }
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <div className="relative">
        <Input
          id={id} type="number" inputMode="decimal" step={step} disabled={disabled}
          value={text}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => {
            setText(e.target.value);
            const n = Number(e.target.value);
            if (e.target.value.trim() !== "" && Number.isFinite(n)) onChange(n / scale);
          }}
          className={cn("pr-10 tabular-nums", error && "border-destructive")}
        />
        <span className="text-muted-foreground pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm">{unit}</span>
      </div>
      {error ? (
        <p id={`${id}-error`} className="text-destructive text-xs">{error}</p>
      ) : hint ? (
        <p className="text-muted-foreground text-xs">{hint}</p>
      ) : null}
    </div>
  );
}

export function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="bg-card space-y-4 rounded-2xl border p-5">
      <div className="space-y-1">
        <h2 className="font-semibold">{title}</h2>
        {description ? <p className="text-muted-foreground text-sm text-pretty">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}

const mxnFmt = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

/** "Ejemplo: … $X → $Y" comparing the saved and the edited price. */
export function PriceExample({ testId, text, before, after }: { testId: string; text: string; before: number | null; after: number | null }) {
  const changed = before !== after;
  return (
    <p data-testid={testId} className="bg-muted/40 rounded-lg px-3 py-2 text-sm">
      <span className="text-muted-foreground">Ejemplo: {text}: </span>
      <span className="tabular-nums">{before === null ? "—" : mxnFmt.format(before)}</span>
      {changed ? (
        <>
          {" → "}
          <strong className="tabular-nums">{after === null ? "—" : mxnFmt.format(after)}</strong>
        </>
      ) : null}
    </p>
  );
}
```

- [ ] **Step 4: Tabs `digital-tab.tsx`, `laser-tab.tsx`, `tienda-tab.tsx`**

Each receives `{ saved: Settings; draft: Settings; setDraft: (s: Settings) => void; errors: Record<string,string>; disabled: boolean; mxnPerUsd: number }` and edits its section immutably (`setDraft({ ...draft, digital: { ...draft.digital, utilidad: v } })`).

`digital-tab.tsx`:

```tsx
"use client";

import { SheetPreview } from "@/components/configurator/sheet-preview";
import { DEFAULT_CONFIG } from "@/lib/configurator/options";
import { quoteOrder } from "@/lib/configurator/pricing";
import { digitalSheetSpec, layoutSheet } from "@/lib/configurator/sheet-layout";
import type { Settings } from "@/lib/settings/schema";
import { NumberField, PriceExample, Section } from "./fields";

export interface TabProps {
  saved: Settings; draft: Settings; setDraft: (s: Settings) => void;
  errors: Record<string, string>; disabled: boolean; mxnPerUsd: number;
}

const EXAMPLE = { ...DEFAULT_CONFIG, material: "bopp-white", laminate: "matte", shape: "rectangle", widthIn: 3, heightIn: 2, labels: 1000 } as const;

export function DigitalTab({ saved, draft, setDraft, errors, disabled, mxnPerUsd }: TabProps) {
  const d = draft.digital;
  const set = (patch: Partial<typeof d>) => setDraft({ ...draft, digital: { ...d, ...patch } });
  const price = (s: Settings) => { const q = quoteOrder(EXAMPLE, mxnPerUsd, s.digital); return q.fits ? q.total : null; };
  const layout = layoutSheet(EXAMPLE.widthIn, EXAMPLE.heightIn, digitalSheetSpec(d));
  return (
    <div className="space-y-4">
      <Section title="Precio" description="Porcentajes sobre el precio de venta, como en el cotizador de planillas.">
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField label="Utilidad" unit="%" scale={100} step={0.5} value={d.utilidad} onChange={(v) => set({ utilidad: v })} error={errors["digital.utilidad"]} disabled={disabled} />
          <NumberField label="Comisión" unit="%" scale={100} step={0.5} value={d.comision} onChange={(v) => set({ comision: v })} error={errors["digital.comision"]} disabled={disabled} />
        </div>
        <PriceExample testId="settings-example-digital" text="1,000 etiquetas de 3 × 2″, BOPP blanco, laminado mate" before={price(saved)} after={price(draft)} />
      </Section>
      <Section title="Planilla" description="Hoja tabloide de 11 × 17″. El margen es el borde sin imprimir; la separación es el espacio entre etiquetas.">
        <div className="grid gap-6 md:grid-cols-[1fr_14rem]">
          <div className="grid content-start gap-4 sm:grid-cols-2">
            <NumberField label="Margen izquierda/derecha" unit="in" step={0.01} value={d.sheetMarginXIn} onChange={(v) => set({ sheetMarginXIn: v })} error={errors["digital.sheetMarginXIn"]} disabled={disabled} />
            <NumberField label="Margen arriba/abajo" unit="in" step={0.01} value={d.sheetMarginYIn} onChange={(v) => set({ sheetMarginYIn: v })} error={errors["digital.sheetMarginYIn"]} disabled={disabled} />
            <NumberField label="Separación entre etiquetas" unit="mm" step={0.5} value={d.labelGapMm} onChange={(v) => set({ labelGapMm: v })} error={errors["digital.labelGapMm"]} disabled={disabled} />
          </div>
          <figure className="space-y-2">
            <SheetPreview config={EXAMPLE} asset={null} layout={layout} showGuides />
            <figcaption className="text-muted-foreground text-center text-xs">
              {layout.perSheet} etiquetas de 3 × 2″ por planilla
            </figcaption>
          </figure>
        </div>
      </Section>
    </div>
  );
}
```

`laser-tab.tsx`:

```tsx
"use client";

import { SheetArt } from "@/components/laser/label-preview";
import { LASER_FORMATS, formatSize, laserFormats, type LaserFormatId } from "@/lib/laser/formats";
import { quoteLaserLabels } from "@/lib/laser/pricing";
import type { LaserLayout, Settings } from "@/lib/settings/schema";
import { NumberField, PriceExample, Section } from "./fields";
import type { TabProps } from "./digital-tab";

const FIELDS: { key: keyof LaserLayout; label: string }[] = [
  { key: "marginTopIn", label: "Margen superior" },
  { key: "marginLeftIn", label: "Margen izquierdo" },
  { key: "gapXIn", label: "Entre columnas" },
  { key: "gapYIn", label: "Entre filas" },
];

export function LaserTab({ saved, draft, setDraft, errors, disabled, mxnPerUsd }: TabProps) {
  const l = draft.laser;
  const setRates = (patch: Partial<Pick<typeof l, "utilidad" | "comision">>) => setDraft({ ...draft, laser: { ...l, ...patch } });
  const setLayout = (id: LaserFormatId, key: keyof LaserLayout, v: number) =>
    setDraft({ ...draft, laser: { ...l, formats: { ...l.formats, [id]: { ...l.formats[id], [key]: v } } } });
  const price = (s: Settings) => quoteLaserLabels({ formatId: "50", print: "color", labels: 1000 }, mxnPerUsd, s.laser).total;
  const formats = laserFormats(l);
  return (
    <div className="space-y-4">
      <Section title="Precio" description="Sobre el precio de lista del proveedor.">
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField label="Utilidad" unit="%" scale={100} step={0.5} value={l.utilidad} onChange={(v) => setRates({ utilidad: v })} error={errors["laser.utilidad"]} disabled={disabled} />
          <NumberField label="Comisión" unit="%" scale={100} step={0.5} value={l.comision} onChange={(v) => setRates({ comision: v })} error={errors["laser.comision"]} disabled={disabled} />
        </div>
        <PriceExample testId="settings-example-laser" text="1,000 etiquetas de 50 por hoja, a color" before={price(saved)} after={price(draft)} />
      </Section>
      <Section title="Formatos" description="Medidas de la hoja carta del proveedor, en pulgadas.">
        <div className="grid gap-4 lg:grid-cols-2">
          {LASER_FORMATS.map((f) => {
            const resolved = formats.find((x) => x.id === f.id)!;
            const hasError = FIELDS.some(({ key }) => errors[`laser.formats.${f.id}.${key}`]);
            return (
              <div key={f.id} className={`flex gap-4 rounded-xl border p-4 ${hasError ? "border-destructive" : ""}`} data-testid={`laser-layout-${f.id}`}>
                <SheetArt asset={null} format={resolved} fit="contain" testId={null} className="mx-0 h-40 w-auto max-w-none shrink-0" />
                <div className="min-w-0 flex-1 space-y-3">
                  <p className="text-sm"><strong>{f.perSheet} por hoja</strong> · {f.name} · {formatSize(f.labelWidthIn, f.labelHeightIn)}</p>
                  <div className="grid grid-cols-2 gap-3">
                    {FIELDS.map(({ key, label }) => (
                      <NumberField key={key} label={label} unit="in" step={0.0625} value={l.formats[f.id][key]} onChange={(v) => setLayout(f.id, key, v)} error={errors[`laser.formats.${f.id}.${key}`]} disabled={disabled} />
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Section>
    </div>
  );
}
```

`tienda-tab.tsx`:

```tsx
"use client";

import { PRODUCTS, variantPriceMxn } from "@/lib/catalog/products";
import type { Settings } from "@/lib/settings/schema";
import { NumberField, PriceExample, Section } from "./fields";
import type { TabProps } from "./digital-tab";

const SHEETS = PRODUCTS.find((p) => p.slug === "hojas-laser")!;
const PACK = SHEETS.variants.find((v) => v.laserFormatId === "30") ?? SHEETS.variants[0];

export function TiendaTab({ saved, draft, setDraft, errors, disabled, mxnPerUsd }: TabProps) {
  const t = draft.tienda;
  const set = (patch: Partial<typeof t>) => setDraft({ ...draft, tienda: { ...t, ...patch } });
  const price = (s: Settings) => variantPriceMxn(PACK, mxnPerUsd, s.tienda);
  return (
    <Section title="Precio" description="Para los productos de la Tienda: hojas en blanco ahora; rollos, ribbons e impresoras cuando tengan precio.">
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField label="Utilidad" unit="%" scale={100} step={0.5} value={t.utilidad} onChange={(v) => set({ utilidad: v })} error={errors["tienda.utilidad"]} disabled={disabled} />
        <NumberField label="Comisión" unit="%" scale={100} step={0.5} value={t.comision} onChange={(v) => set({ comision: v })} error={errors["tienda.comision"]} disabled={disabled} />
      </div>
      <PriceExample testId="settings-example-tienda" text={`${SHEETS.name}, ${PACK.label}`} before={price(saved)} after={price(draft)} />
    </Section>
  );
}
```

- [ ] **Step 5: History `history-tab.tsx`**

```tsx
"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { diffSettings } from "@/lib/settings/diff";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import type { SettingsVersion } from "@/lib/settings/server";

const when = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Monterrey" });

export function HistoryTab({ history, current, canEdit, onRestore }: {
  history: SettingsVersion[]; current: number | null; canEdit: boolean; onRestore: (id: number) => void;
}) {
  const [confirming, setConfirming] = useState<number | null>(null);
  if (history.length === 0) {
    return <p className="text-muted-foreground text-sm">Aún no hay cambios guardados: se usan los valores iniciales.</p>;
  }
  return (
    <ol className="divide-y rounded-2xl border">
      {history.map((v, i) => {
        const previous = history[i + 1]?.settings ?? DEFAULT_SETTINGS;
        const changes = diffSettings(previous, v.settings);
        return (
          <li key={v.id} data-testid="history-row" className="flex flex-wrap items-start justify-between gap-3 p-4">
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-medium">
                Versión {v.id}{v.id === current ? " · en uso" : ""}{v.restoredFrom ? ` · restaurada de la ${v.restoredFrom}` : ""}
              </p>
              <p className="text-muted-foreground text-xs">{when.format(v.createdAt)} · {v.createdByName ?? "Usuario eliminado"}</p>
              <ul className="text-sm">
                {changes.length ? changes.map((c) => <li key={c}>{c}</li>) : <li className="text-muted-foreground">Sin cambios</li>}
              </ul>
            </div>
            {canEdit && v.id !== current ? (
              confirming === v.id ? (
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => { setConfirming(null); onRestore(v.id); }}>Sí, restaurar</Button>
                  <Button size="sm" variant="outline" onClick={() => setConfirming(null)}>Cancelar</Button>
                </div>
              ) : (
                <Button size="sm" variant="outline" onClick={() => setConfirming(v.id)}>Restaurar</Button>
              )
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
```

`SettingsVersion` is imported as a type only, so the `server-only` module is not bundled.

- [ ] **Step 6: Form `settings-form.tsx`**

```tsx
"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { restoreSettings, saveSettings, type SaveSettingsResult } from "@/lib/settings/actions";
import { validateSettings, type Settings } from "@/lib/settings/schema";
import type { SettingsVersion } from "@/lib/settings/server";
import { DigitalTab } from "./digital-tab";
import { HistoryTab } from "./history-tab";
import { LaserTab } from "./laser-tab";
import { TiendaTab } from "./tienda-tab";

const ERRORS: Record<Exclude<SaveSettingsResult, { ok: true }>["error"], string> = {
  forbidden: "Solo el dueño puede cambiar los ajustes.",
  stale: "Alguien guardó cambios mientras editabas. Recarga para ver la versión actual.",
  invalid: "Revisa los campos marcados.",
  server: "No pudimos guardar. Intenta de nuevo.",
};

export function SettingsForm({ settings, version, history, canEdit, mxnPerUsd }: {
  settings: Settings; version: number | null; history: SettingsVersion[]; canEdit: boolean; mxnPerUsd: number;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState(settings);
  const [status, setStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(settings), [draft, settings]);
  const check = validateSettings(draft);
  const errors = check.ok ? {} : check.errors;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const run = (action: () => Promise<SaveSettingsResult>, okText: string) =>
    startTransition(async () => {
      const result = await action();
      if (result.ok) {
        setStatus({ kind: "ok", text: okText });
        router.refresh();
      } else {
        setStatus({ kind: "error", text: ERRORS[result.error] });
      }
    });

  const disabled = !canEdit || pending;
  const tab = { saved: settings, draft, setDraft, errors, disabled, mxnPerUsd };
  return (
    <div className="space-y-4 pb-24">
      {!canEdit ? (
        <p className="bg-muted/50 rounded-lg border px-3 py-2 text-sm">Solo el dueño puede cambiar los ajustes. Tú puedes verlos.</p>
      ) : null}
      {status ? (
        <p role="status" data-testid="settings-status" className={status.kind === "ok" ? "text-sm text-emerald-700 dark:text-emerald-400" : "text-destructive text-sm"}>
          {status.text}
        </p>
      ) : null}
      <Tabs defaultValue="digital">
        <TabsList>
          <TabsTrigger value="digital" data-testid="settings-tab-digital">Etiqueta digital</TabsTrigger>
          <TabsTrigger value="laser" data-testid="settings-tab-laser">Etiqueta láser</TabsTrigger>
          <TabsTrigger value="tienda" data-testid="settings-tab-tienda">Tienda</TabsTrigger>
          <TabsTrigger value="historial" data-testid="settings-tab-historial">Historial</TabsTrigger>
        </TabsList>
        <TabsContent value="digital" className="pt-4"><DigitalTab {...tab} /></TabsContent>
        <TabsContent value="laser" className="pt-4"><LaserTab {...tab} /></TabsContent>
        <TabsContent value="tienda" className="pt-4"><TiendaTab {...tab} /></TabsContent>
        <TabsContent value="historial" className="pt-4">
          <HistoryTab history={history} current={version} canEdit={canEdit && !pending}
            onRestore={(id) => run(() => restoreSettings(id, version), `Versión ${id} restaurada.`)} />
        </TabsContent>
      </Tabs>
      {canEdit && dirty ? (
        <div className="bg-background/95 fixed inset-x-0 bottom-0 z-40 border-t backdrop-blur">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-8">
            <p className="text-sm font-medium">{check.ok ? "Cambios sin guardar" : "Revisa los campos marcados"}</p>
            <div className="flex gap-2">
              <Button variant="outline" data-testid="settings-discard" disabled={pending} onClick={() => { setDraft(settings); setStatus(null); }}>Descartar</Button>
              <Button data-testid="settings-save" disabled={pending || !check.ok}
                onClick={() => run(() => saveSettings(draft, version), "Cambios guardados. Los precios nuevos ya usan estos valores.")}>
                {pending ? "Guardando…" : "Guardar cambios"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
```

If the generated `tabs.tsx` exports different names (base-ui uses `Tabs`, `TabsList`, `TabsTrigger`/`TabsTab`, `TabsContent`/`TabsPanel`), use the generated names.

- [ ] **Step 7: Links**

`src/components/site/user-menu.tsx`, inside the `isStaffRole(...)` block, add after the "Pedidos (admin)" item (wrap both items in a fragment):

```tsx
<DropdownMenuItem render={<Link href="/admin/ajustes" />}>
  <SlidersHorizontalIcon />
  Ajustes (admin)
</DropdownMenuItem>
```

(import `SlidersHorizontalIcon` from `lucide-react`). In `src/app/admin/pedidos/page.tsx`, next to the page heading, add `<Link href="/admin/ajustes" className="text-sm font-medium underline-offset-4 hover:underline">Ajustes</Link>`.

- [ ] **Step 8: Verify by hand and with checks**

Run: `pnpm exec tsc --noEmit -p . && pnpm lint && pnpm test`
Then, with the user's dev server already running (do not start or restart it), screenshot `/admin/ajustes` signed in as an owner from a throwaway Playwright spec using `signInAs(context, "owner")` (screenshots into `test-results/shots`, then delete the spec and remove the e2e user with `cleanup`). Check desktop and 390 px wide: tabs fit, cards stack, the sticky bar doesn't cover content.

- [ ] **Step 9: Commit**

```bash
pnpm exec prettier --write src/app/admin src/components/admin/settings src/components/ui/tabs.tsx src/components/site/user-menu.tsx
git add src/app/admin/ajustes/page.tsx src/components/admin/settings src/components/ui/tabs.tsx src/components/site/user-menu.tsx src/app/admin/pedidos/page.tsx package.json pnpm-lock.yaml
git commit -m "feat(admin): settings page with pricing, layout and history"
```

(`package.json`/`pnpm-lock.yaml` only if the shadcn command added a dependency.)

---

### Task 6: End-to-end test and docs

**Files:**
- Create: `e2e/settings.spec.ts`
- Modify: `CLAUDE.md`, `docs/PENDING.md`

**Interfaces:**
- Consumes: `signInAs`, `cleanup`, `hasDb`, `deleteSettingsVersions` from `e2e/fixtures/db.ts`; test ids from Task 5; laser designer test ids (`laser-format-50`, `file-input`) and the price card text.

- [ ] **Step 1: Write the e2e test** `e2e/settings.spec.ts`

```ts
import { expect, test } from "@playwright/test";
import { cleanup, deleteSettingsVersions, hasDb, signInAs } from "./fixtures/db";

test("the settings page is not found for guests", async ({ page }) => {
  expect((await page.goto("/admin/ajustes"))?.status()).toBe(404);
});

test.describe("with the staging database", () => {
  test.skip(!!process.env.CI || !hasDb, "Needs DATABASE_URL and BETTER_AUTH_SECRET (local only).");
  const created = { userIds: [] as string[], orderIds: [] as string[] };
  const versions: number[] = [];
  test.afterAll(async () => {
    await deleteSettingsVersions(versions);
    await cleanup(created);
  });

  test("staff can look but not change", async ({ context, page }) => {
    const { userId } = await signInAs(context, "staff");
    created.userIds.push(userId);
    await page.goto("/admin/ajustes");
    await expect(page.getByText("Solo el dueño puede cambiar los ajustes. Tú puedes verlos.")).toBeVisible();
    await expect(page.getByRole("tabpanel").getByLabel("Utilidad")).toBeDisabled();
  });

  test("the owner raises laser utilidad and the designer price follows", async ({ context, page }) => {
    const { userId } = await signInAs(context, "owner");
    created.userIds.push(userId);

    const priceOf = async () => {
      await page.goto("/etiquetas-laser?formato=50");
      const text = await page.getByTestId("laser-price").first().innerText();
      return Number(text.replace(/[^0-9.]/g, ""));
    };
    const before = await priceOf();

    await page.goto("/admin/ajustes");
    await page.getByTestId("settings-tab-laser").click();
    // Only the visible tab panel is in the accessibility tree.
    await page.getByRole("tabpanel").getByLabel("Utilidad").fill("10");
    await page.getByTestId("settings-save").click();
    await expect(page.getByTestId("settings-status")).toHaveText(/Cambios guardados/);
    const row = page.getByTestId("history-row").first();
    await expect(row).toContainText("Láser · utilidad 0 % → 10 %");
    versions.push(Number((await row.innerText()).match(/Versión (\d+)/)![1]));

    const after = await priceOf();
    expect(after / before).toBeCloseTo(0.92 / 0.82, 2);

    // Restore the version in use before the test (or defaults): restoring
    // the second row brings the old price back.
    await page.goto("/admin/ajustes");
    await page.getByTestId("settings-tab-historial").click();
    const rows = page.getByTestId("history-row");
    if ((await rows.count()) > 1) {
      await rows.nth(1).getByRole("button", { name: "Restaurar" }).click();
      await page.getByRole("button", { name: "Sí, restaurar" }).click();
      await expect(page.getByTestId("settings-status")).toHaveText(/restaurada/);
      versions.push(Number((await rows.first().innerText()).match(/Versión (\d+)/)![1]));
      expect(await priceOf()).toBeCloseTo(before, 2);
    }
  });
});
```

Before writing `priceOf`, open `src/components/laser/laser-designer.tsx` / its price component and use the test id that the price total actually has; if it has none, add `data-testid="laser-price"` to the element showing the total (both the card and sidebar variants share the component) in this task. If the laser price only appears after uploading a design, upload `makePdf(216, 144)` first, as `e2e/laser.spec.ts` does.

`deleteSettingsVersions` must delete the newest first only if FK/ordering matters; with no FK between versions, one `delete … where id = any(...)` is enough, and after it the newest remaining row (the one in use before the test) is current again.

- [ ] **Step 2: Run it**

Run (dev server already running): `pnpm playwright test e2e/settings.spec.ts --project=chromium`
Expected: 3 passed. Then confirm `/etiquetas-laser` shows the original price.

- [ ] **Step 3: Docs**

`CLAUDE.md`: in the architecture notes, add a bullet:

> **Admin settings** — `/admin/ajustes` (owner edits, staff view). Utilidad/comisión for digital, laser and Tienda, the digital planilla margins and gap, and each laser format's margins and gaps live in the append-only `settings_version` table (newest row in use; unique `base_version` rejects stale saves; restore copies an old row). `getSettings()` (`src/lib/settings/server.ts`) reads it once per request; defaults in `src/lib/settings/schema.ts` equal the original constants. Pricing functions take the settings section as an argument and `PriceContext` carries `settings`; checkout re-prices with the current settings.

Also change the laser bullet's "Sheet margins and gaps are provisional (`TODO(owner)`)" to say they are editable in `/admin/ajustes` (defaults still provisional). Remove any mention of `MARGIN` / `AGENT_COMMISSION` constants.

`docs/PENDING.md`: in "Waiting on the owner", change the laser margins item to "enter the real values in `/admin/ajustes` → Etiqueta láser → Formatos"; delete the "In progress" section.

- [ ] **Step 4: Final verification**

Run: `pnpm test && pnpm test:db && pnpm exec tsc --noEmit -p . && pnpm lint && pnpm build`
Then the full local e2e suite: `pnpm test:e2e --project=chromium`.
Expected: everything passes.

- [ ] **Step 5: Commit**

```bash
pnpm exec prettier --write e2e/settings.spec.ts CLAUDE.md docs/PENDING.md
git add e2e/settings.spec.ts CLAUDE.md docs/PENDING.md src/components/laser
git commit -m "test(settings): owner changes a price end to end; document settings"
```
