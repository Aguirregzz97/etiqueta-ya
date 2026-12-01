# Label Configurator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build `/configurador`: upload a label design, choose material, finish, shape, size and quantity, and see a live layered preview, an optional 3D view and an instant (placeholder) price, ending in a demo checkout.

**Architecture:** Pure, unit-tested logic in `src/lib/configurator/` (catalog, pricing, units, shape paths, state reducer, 3D surface params) and `src/lib/design-file/` (file checks and loaders that turn an upload into a `DesignAsset`). Client components in `src/components/configurator/` read one `useConfigurator` hook. The preview is one SVG in inch units. The 3D view is a lazily loaded React Three Fiber component. Everything runs in the browser, and uploaded files never leave it.

**Tech Stack:** Next.js 16 (App Router), React 19.3, TypeScript 6, Tailwind 4, shadcn/ui (base-nova on `@base-ui/react`), pdfjs-dist 6, three + @react-three/fiber 9 + @react-three/drei 10, Vitest 5, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-30-label-configurator-design.md`

## Global Constraints

- Package manager: **pnpm** only.
- shadcn components are installed with `pnpm dlx shadcn@latest add <name>`. Never hand-write files in `src/components/ui/`. The primitives are `@base-ui/react`, not Radix (`render` prop instead of `asChild`, `data-open` instead of `data-state`).
- Customer-facing copy: **Spanish (es-MX)**. Code identifiers, comments: English.
- Prices in **MXN**. Sizes stored internally in **inches**; cm is display-only.
- Do **not** bump React: `@react-three/fiber` 9 requires `react` / `react-dom` `>=19 <19.4` (installed: 19.3.1).
- TypeScript stays `^6`, ESLint stays `^9` (see CLAUDE.md "Version constraints").
- Uploaded files are processed only in the browser. No server routes, no uploads.
- **Commits: local branch only.** The user explicitly approved committing each finished task on the local branch `feat/label-configurator`. Never push, never touch `main`, never merge. Each task ends with its verification step and then one commit with a conventional message (e.g. `feat: add placeholder pricing`) ending in the line `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. The repo's `shipping-changes` review gates (user review, `/code-review`, approval) apply before anything reaches `main`. Task 12 is the hand-off.
- Verification commands: `pnpm test`, `pnpm lint`, `pnpm format:check`, `npx tsc --noEmit`, `pnpm build`. Run `pnpm format` before `format:check` when files were added.

## File Structure

```
src/lib/configurator/
  types.ts            ids + LabelConfig
  options.ts          catalog, limits, presets, help text, findChoice()
  units.ts            in↔cm, clamping, circle rule, formatLength()
  shape-path.ts       shapePath(): SVG path for each shape
  pricing.ts          placeholder rates + calculatePrice()
  state.ts            configuratorReducer + initialState
  label-surface.ts    3D surface params per material/finish
  *.test.ts           unit tests next to each module
src/lib/design-file/
  types.ts            DesignFormat, DesignAsset
  check-file.ts       checkFile(), isLowResolution(), ACCEPT_ATTR
  load-image.ts       PNG / JPG / SVG loader
  load-pdf.ts         PDF / AI loader (pdf.js)
  load-design.ts      loadDesign(): picks the loader
  *.test.ts
src/components/configurator/
  use-configurator.ts state hook (reducer + upload + price)
  use-animated-number.ts
  messages.ts         Spanish error / tip strings
  choice-group.tsx    reusable pill selector with help line
  size-picker.tsx
  file-drop.tsx
  options-panel.tsx
  preview-stage.tsx   layered SVG preview
  material-looks.ts   per-material preview treatment
  preview-panel.tsx   stage + overlay controls + 3D dialog
  price-summary.tsx   price + Pagar + demo checkout dialog
  preview-3d.tsx      lazy 3D scenes (default export)
  label-texture.ts    canvas texture for 3D
  webgl.ts            isWebGLAvailable()
  configurator.tsx    layout A
src/app/configurador/page.tsx
e2e/configurator.spec.ts, e2e/fixtures/make-pdf.ts
vitest.config.ts, playwright.config.ts
```

The spec listed one file per picker (`material-picker.tsx` etc.). This plan replaces those four near-identical files with one reusable `choice-group.tsx` used by `options-panel.tsx`. Behavior is unchanged.

---

### Task 1: Test tooling, types and catalog

**Files:**
- Create: `vitest.config.ts`, `src/lib/configurator/types.ts`, `src/lib/configurator/options.ts`
- Test: `src/lib/configurator/options.test.ts`
- Modify: `package.json` (scripts), `.claude/settings.json` (allow `pnpm test`)

**Interfaces:**
- Produces: types `MaterialId`, `FinishId`, `ShapeId`, `Unit`, `BackdropId`, `Quantity`, `LabelConfig`; `Choice<T>`; constants `MATERIALS`, `FINISHES`, `SHAPES`, `BACKDROPS`, `QUANTITY_STEPS`, `SIZE_LIMITS_IN`, `SIZE_PRESETS_IN`, `ROUNDED_CORNER_RADIUS_IN`, `MAX_FILE_BYTES`, `MIN_PRINT_DPI`, `DEFAULT_CONFIG`; `findChoice(list, id)`.

- [ ] **Step 1: Install Vitest**

```bash
pnpm add -D vitest vite
```

Then in `package.json` `scripts` add:

```json
"test": "vitest run",
"test:watch": "vitest"
```

Create `vitest.config.ts`:

```ts
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
```

In `.claude/settings.json`, add `"Bash(pnpm test)"` to `permissions.allow`.

- [ ] **Step 2: Write the failing test** `src/lib/configurator/options.test.ts`

```ts
import { describe, expect, it } from "vitest";
import {
  DEFAULT_CONFIG,
  FINISHES,
  MATERIALS,
  QUANTITY_STEPS,
  SHAPES,
  SIZE_LIMITS_IN,
  findChoice,
} from "./options";

describe("catalog", () => {
  it("has the five materials from the spec, in order", () => {
    expect(MATERIALS.map((m) => m.id)).toEqual([
      "coated-matte",
      "coated-gloss",
      "bopp-white",
      "bopp-clear",
      "bopp-metallic",
    ]);
  });

  it("gives every material, finish and shape Spanish help text", () => {
    for (const choice of [...MATERIALS, ...FINISHES, ...SHAPES]) {
      expect(choice.help.length).toBeGreaterThan(10);
    }
  });

  it("finds a choice by id", () => {
    expect(findChoice(MATERIALS, "bopp-clear").label).toBe("BOPP transparente");
  });

  it("throws for an unknown id", () => {
    expect(() => findChoice(MATERIALS, "nope" as never)).toThrow();
  });

  it("has a default config inside the limits", () => {
    expect(DEFAULT_CONFIG.widthIn).toBeGreaterThanOrEqual(SIZE_LIMITS_IN.min);
    expect(DEFAULT_CONFIG.widthIn).toBeLessThanOrEqual(SIZE_LIMITS_IN.max);
    expect(QUANTITY_STEPS).toContain(DEFAULT_CONFIG.quantity);
  });
});
```

- [ ] **Step 3: Run it and confirm it fails**

Run: `pnpm test`
Expected: FAIL, cannot resolve `./options`.

- [ ] **Step 4: Create `src/lib/configurator/types.ts`**

```ts
export type MaterialId =
  | "coated-matte"
  | "coated-gloss"
  | "bopp-white"
  | "bopp-clear"
  | "bopp-metallic";

export type FinishId = "laminated" | "unlaminated";

export type ShapeId = "rectangle" | "rounded" | "circle" | "oval" | "file-contour";

export type Unit = "in" | "cm";

export type BackdropId = "glass" | "amber" | "dark";

export type Quantity = 100 | 250 | 500 | 1000 | 2500 | 5000;

export interface LabelConfig {
  material: MaterialId;
  finish: FinishId;
  shape: ShapeId;
  widthIn: number;
  heightIn: number;
  unit: Unit;
  quantity: Quantity;
  backdrop: BackdropId;
}
```

- [ ] **Step 5: Create `src/lib/configurator/options.ts`**

```ts
import type {
  BackdropId,
  FinishId,
  LabelConfig,
  MaterialId,
  Quantity,
  ShapeId,
} from "./types";

export interface Choice<T extends string | number> {
  id: T;
  label: string;
  help: string;
}

export const MATERIALS: readonly Choice<MaterialId>[] = [
  {
    id: "coated-matte",
    label: "Couché satín mate",
    help: "Papel con acabado suave y sin brillo. Ideal para productos secos y empaques.",
  },
  {
    id: "coated-gloss",
    label: "Couché satín brillante",
    help: "Papel con brillo que hace resaltar los colores de tu diseño.",
  },
  {
    id: "bopp-white",
    label: "BOPP blanco",
    help: "Plástico blanco resistente al agua y aceite, ideal para productos refrigerados o de baño.",
  },
  {
    id: "bopp-clear",
    label: "BOPP transparente",
    help: "Plástico transparente: tu producto se ve a través de la etiqueta.",
  },
  {
    id: "bopp-metallic",
    label: "BOPP metalizado",
    help: "Plástico con acabado plateado metálico para un look premium.",
  },
];

export const FINISHES: readonly Choice<FinishId>[] = [
  {
    id: "unlaminated",
    label: "Sin laminar",
    help: "Acabado natural del material. La opción más económica.",
  },
  {
    id: "laminated",
    label: "Laminada",
    help: "Capa protectora contra rayones, humedad y roce.",
  },
];

export const SHAPES: readonly Choice<ShapeId>[] = [
  { id: "rectangle", label: "Rectángulo", help: "Esquinas rectas, aprovecha todo el espacio." },
  { id: "rounded", label: "Redondeada", help: "Rectángulo con esquinas suaves, la más popular." },
  { id: "circle", label: "Círculo", help: "Mismo ancho y alto; ideal para tapas y sellos." },
  { id: "oval", label: "Óvalo", help: "Forma elíptica, elegante para frascos y botellas." },
  {
    id: "file-contour",
    label: "Corte según mi archivo",
    help: "Tu archivo ya incluye la línea de corte (por ejemplo, una capa CutContour).",
  },
];

export const BACKDROPS: readonly { id: BackdropId; label: string; color: string }[] = [
  { id: "glass", label: "Vidrio", color: "#dfe9ec" },
  { id: "amber", label: "Ámbar", color: "#8a4b1f" },
  { id: "dark", label: "Oscuro", color: "#23272b" },
];

export const QUANTITY_STEPS: readonly Quantity[] = [100, 250, 500, 1000, 2500, 5000];

export const SIZE_LIMITS_IN = { min: 0.5, max: 12 } as const;

export const SIZE_PRESETS_IN: readonly { widthIn: number; heightIn: number }[] = [
  { widthIn: 1, heightIn: 1 },
  { widthIn: 2, heightIn: 2 },
  { widthIn: 3, heightIn: 2 },
  { widthIn: 3, heightIn: 3 },
  { widthIn: 4, heightIn: 2 },
  { widthIn: 4, heightIn: 6 },
];

export const ROUNDED_CORNER_RADIUS_IN = 0.125;

export const MAX_FILE_BYTES = 50 * 1024 * 1024;

export const MIN_PRINT_DPI = 150;

export const DEFAULT_CONFIG: LabelConfig = {
  material: "coated-matte",
  finish: "unlaminated",
  shape: "rounded",
  widthIn: 3,
  heightIn: 2,
  unit: "in",
  quantity: 500,
  backdrop: "amber",
};

export function findChoice<T extends string | number>(
  list: readonly Choice<T>[],
  id: T,
): Choice<T> {
  const choice = list.find((c) => c.id === id);
  if (!choice) throw new Error(`Unknown option id: ${String(id)}`);
  return choice;
}
```

- [ ] **Step 6: Run tests and confirm they pass**

Run: `pnpm test`
Expected: PASS (5 tests).

- [ ] **Step 7: Verify tooling**

Run: `pnpm format && pnpm lint && npx tsc --noEmit`
Expected: no errors. Leave changes uncommitted.

---

### Task 2: Units and shape paths

**Files:**
- Create: `src/lib/configurator/units.ts`, `src/lib/configurator/shape-path.ts`
- Test: `src/lib/configurator/units.test.ts`, `src/lib/configurator/shape-path.test.ts`

**Interfaces:**
- Consumes: `SIZE_LIMITS_IN`, `ROUNDED_CORNER_RADIUS_IN` from `options.ts`; `ShapeId`, `Unit` from `types.ts`.
- Produces:
  - `CM_PER_IN: number`
  - `toUnit(valueIn: number, unit: Unit): number`
  - `fromUnit(value: number, unit: Unit): number`
  - `clampSizeIn(valueIn: number): { value: number; clamped: boolean }`
  - `formatLength(valueIn: number, unit: Unit): string` (e.g. `"3 in"`, `"7.62 cm"`)
  - `applyShapeRule(widthIn, heightIn, shape: ShapeId, changed: "width" | "height"): { widthIn: number; heightIn: number }`
  - `shapePath(shape: ShapeId, w: number, h: number, x?: number, y?: number): string`

- [ ] **Step 1: Write the failing tests**

`src/lib/configurator/units.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { applyShapeRule, clampSizeIn, formatLength, fromUnit, toUnit } from "./units";

describe("units", () => {
  it("converts inches to cm and back", () => {
    expect(toUnit(3, "cm")).toBeCloseTo(7.62);
    expect(toUnit(3, "in")).toBe(3);
    expect(fromUnit(7.62, "cm")).toBeCloseTo(3);
    expect(fromUnit(toUnit(2.37, "cm"), "cm")).toBeCloseTo(2.37, 10);
  });

  it("clamps sizes to 0.5–12 in", () => {
    expect(clampSizeIn(0.2)).toEqual({ value: 0.5, clamped: true });
    expect(clampSizeIn(15)).toEqual({ value: 12, clamped: true });
    expect(clampSizeIn(3)).toEqual({ value: 3, clamped: false });
    expect(clampSizeIn(Number.NaN)).toEqual({ value: 0.5, clamped: true });
  });

  it("formats lengths in the active unit", () => {
    expect(formatLength(3, "in")).toBe("3 in");
    expect(formatLength(3, "cm")).toBe("7.62 cm");
    expect(formatLength(1 / 3, "in")).toBe("0.33 in");
  });

  it("locks circles to equal sides", () => {
    expect(applyShapeRule(3, 2, "circle", "width")).toEqual({ widthIn: 3, heightIn: 3 });
    expect(applyShapeRule(3, 2, "circle", "height")).toEqual({ widthIn: 2, heightIn: 2 });
    expect(applyShapeRule(3, 2, "oval", "width")).toEqual({ widthIn: 3, heightIn: 2 });
  });
});
```

`src/lib/configurator/shape-path.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { shapePath } from "./shape-path";

describe("shapePath", () => {
  it("draws rectangles and file contours as plain boxes", () => {
    expect(shapePath("rectangle", 3, 2)).toBe("M0 0H3V2H0Z");
    expect(shapePath("file-contour", 3, 2, 1, 1)).toBe("M1 1H4V3H1Z");
  });

  it("rounds corners with the fixed radius", () => {
    expect(shapePath("rounded", 3, 2)).toContain("A0.125 0.125");
  });

  it("draws ovals and circles as two arcs", () => {
    const d = shapePath("oval", 4, 2);
    expect(d.startsWith("M0 1")).toBe(true);
    expect(d).toContain("A2 1");
  });
});
```

- [ ] **Step 2: Run them and confirm they fail**

Run: `pnpm test`
Expected: FAIL, cannot resolve `./units` and `./shape-path`.

- [ ] **Step 3: Create `src/lib/configurator/units.ts`**

```ts
import { SIZE_LIMITS_IN } from "./options";
import type { ShapeId, Unit } from "./types";

export const CM_PER_IN = 2.54;

export function toUnit(valueIn: number, unit: Unit): number {
  return unit === "in" ? valueIn : valueIn * CM_PER_IN;
}

export function fromUnit(value: number, unit: Unit): number {
  return unit === "in" ? value : value / CM_PER_IN;
}

export function clampSizeIn(valueIn: number): { value: number; clamped: boolean } {
  if (!Number.isFinite(valueIn)) return { value: SIZE_LIMITS_IN.min, clamped: true };
  const value = Math.min(SIZE_LIMITS_IN.max, Math.max(SIZE_LIMITS_IN.min, valueIn));
  return { value, clamped: value !== valueIn };
}

export function formatLength(valueIn: number, unit: Unit): string {
  return `${Number(toUnit(valueIn, unit).toFixed(2))} ${unit}`;
}

export function applyShapeRule(
  widthIn: number,
  heightIn: number,
  shape: ShapeId,
  changed: "width" | "height",
): { widthIn: number; heightIn: number } {
  if (shape !== "circle") return { widthIn, heightIn };
  return changed === "height"
    ? { widthIn: heightIn, heightIn }
    : { widthIn, heightIn: widthIn };
}
```

- [ ] **Step 4: Create `src/lib/configurator/shape-path.ts`**

```ts
import { ROUNDED_CORNER_RADIUS_IN } from "./options";
import type { ShapeId } from "./types";

export function shapePath(shape: ShapeId, w: number, h: number, x = 0, y = 0): string {
  switch (shape) {
    case "rectangle":
    case "file-contour":
      return `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
    case "rounded": {
      const r = Math.min(ROUNDED_CORNER_RADIUS_IN, w / 2, h / 2);
      return (
        `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}` +
        `V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}` +
        `H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}` +
        `V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`
      );
    }
    case "circle":
    case "oval": {
      const rx = w / 2;
      const ry = h / 2;
      const cx = x + rx;
      const cy = y + ry;
      return (
        `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}` +
        `A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`
      );
    }
  }
}
```

- [ ] **Step 5: Run tests and confirm they pass**

Run: `pnpm test`
Expected: PASS.

- [ ] **Step 6: Verify**

Run: `pnpm format && pnpm lint && npx tsc --noEmit`
Expected: no errors.

---

### Task 3: Placeholder pricing

**Files:**
- Create: `src/lib/configurator/pricing.ts`
- Test: `src/lib/configurator/pricing.test.ts`

**Interfaces:**
- Consumes: `LabelConfig`, `MaterialId`, `Quantity` from `types.ts`.
- Produces:
  - `MATERIAL_RATES_MXN_PER_SQ_IN: Record<MaterialId, number>`
  - `LAMINATION_RATE_MXN_PER_SQ_IN`, `SETUP_FEE_MXN`, `IVA_RATE`, `IS_PLACEHOLDER_PRICING`
  - `QUANTITY_DISCOUNTS: Record<Quantity, number>`
  - `interface PriceBreakdown { unitPrice: number; subtotal: number; setupFee: number; iva: number; total: number }`
  - `calculatePrice(config: Pick<LabelConfig, "material" | "finish" | "widthIn" | "heightIn" | "quantity">): PriceBreakdown`

- [ ] **Step 1: Write the failing test** `src/lib/configurator/pricing.test.ts`

```ts
import { describe, expect, it } from "vitest";
import { QUANTITY_STEPS } from "./options";
import { QUANTITY_DISCOUNTS, calculatePrice } from "./pricing";

const base = {
  material: "coated-matte",
  finish: "laminated",
  widthIn: 3,
  heightIn: 2,
  quantity: 500,
} as const;

describe("calculatePrice", () => {
  it("matches the worked example in the spec", () => {
    expect(calculatePrice(base)).toEqual({
      unitPrice: 1.22,
      subtotal: 378,
      setupFee: 150,
      iva: 84.48,
      total: 612.48,
    });
  });

  it("charges less without lamination", () => {
    expect(calculatePrice({ ...base, finish: "unlaminated" }).total).toBe(487.2);
  });

  it("applies no discount at 100 pieces", () => {
    expect(calculatePrice({ ...base, quantity: 100 }).total).toBe(271.44);
  });

  it("prices metallic BOPP above couché mate", () => {
    const metallic = calculatePrice({ ...base, material: "bopp-metallic" });
    expect(metallic.total).toBeGreaterThan(calculatePrice(base).total);
  });

  it("defines a discount for every quantity step", () => {
    for (const q of QUANTITY_STEPS) {
      expect(QUANTITY_DISCOUNTS[q]).toBeGreaterThanOrEqual(0);
    }
  });
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `pnpm test`
Expected: FAIL, cannot resolve `./pricing`.

- [ ] **Step 3: Create `src/lib/configurator/pricing.ts`**

```ts
import type { LabelConfig, MaterialId, Quantity } from "./types";

// Placeholder numbers: replace with real rates before launch.
export const IS_PLACEHOLDER_PRICING = true;

export const MATERIAL_RATES_MXN_PER_SQ_IN: Record<MaterialId, number> = {
  "coated-matte": 0.1,
  "coated-gloss": 0.11,
  "bopp-white": 0.16,
  "bopp-clear": 0.18,
  "bopp-metallic": 0.22,
};

export const LAMINATION_RATE_MXN_PER_SQ_IN = 0.04;

export const QUANTITY_DISCOUNTS: Record<Quantity, number> = {
  100: 0,
  250: 0.05,
  500: 0.1,
  1000: 0.2,
  2500: 0.3,
  5000: 0.4,
};

export const SETUP_FEE_MXN = 150;

export const IVA_RATE = 0.16;

export interface PriceBreakdown {
  unitPrice: number;
  subtotal: number;
  setupFee: number;
  iva: number;
  total: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function calculatePrice(
  config: Pick<LabelConfig, "material" | "finish" | "widthIn" | "heightIn" | "quantity">,
): PriceBreakdown {
  const area = config.widthIn * config.heightIn;
  const unitBase = area * MATERIAL_RATES_MXN_PER_SQ_IN[config.material];
  const unitLamination =
    config.finish === "laminated" ? area * LAMINATION_RATE_MXN_PER_SQ_IN : 0;
  const discount = QUANTITY_DISCOUNTS[config.quantity];
  const subtotal = (unitBase + unitLamination) * config.quantity * (1 - discount);
  const totalPreTax = subtotal + SETUP_FEE_MXN;
  const iva = totalPreTax * IVA_RATE;
  const total = totalPreTax + iva;

  return {
    unitPrice: round2(total / config.quantity),
    subtotal: round2(subtotal),
    setupFee: SETUP_FEE_MXN,
    iva: round2(iva),
    total: round2(total),
  };
}
```

- [ ] **Step 4: Run tests and confirm they pass**

Run: `pnpm test`
Expected: PASS.

- [ ] **Step 5: Verify**

Run: `pnpm format && pnpm lint && npx tsc --noEmit`
Expected: no errors.

---

### Task 4: Design file checks and loaders

**Files:**
- Create: `src/lib/design-file/types.ts`, `src/lib/design-file/check-file.ts`, `src/lib/design-file/load-image.ts`, `src/lib/design-file/load-pdf.ts`, `src/lib/design-file/load-design.ts`
- Test: `src/lib/design-file/check-file.test.ts`, `src/lib/design-file/load-design.test.ts`
- Modify: `package.json` (dependency `pdfjs-dist`)

**Interfaces:**
- Consumes: `MAX_FILE_BYTES`, `MIN_PRINT_DPI` from `options.ts`.
- Produces:
  - `type DesignFormat = "pdf" | "ai" | "png" | "jpg" | "svg" | "cdr"`
  - `type PlaceholderReason = "cdr" | "ai-no-pdf" | "unreadable"`
  - `type DesignAsset = { kind: "image"; fileName: string; format: DesignFormat; src: string; widthPx: number; heightPx: number; physicalSizeIn?: { width: number; height: number }; pageCount?: number } | { kind: "placeholder"; fileName: string; format: DesignFormat; reason: PlaceholderReason }`
  - `type FileError = "unsupported" | "too-large"`
  - `checkFile(name: string, sizeBytes: number): { ok: true; format: DesignFormat } | { ok: false; error: FileError }`
  - `effectiveDpi(widthPx: number, labelWidthIn: number): number`
  - `isLowResolution(asset: DesignAsset | null, labelWidthIn: number): boolean`
  - `ACCEPT_ATTR: string`
  - `loadDesign(file: File, format: DesignFormat): Promise<DesignAsset>` (never rejects; failures become placeholders)

- [ ] **Step 1: Write the failing tests**

`src/lib/design-file/check-file.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { checkFile, effectiveDpi, isLowResolution } from "./check-file";
import type { DesignAsset } from "./types";

const MB = 1024 * 1024;

describe("checkFile", () => {
  it("detects formats by extension, case-insensitively", () => {
    expect(checkFile("logo.PDF", 1)).toEqual({ ok: true, format: "pdf" });
    expect(checkFile("foto.jpeg", 1)).toEqual({ ok: true, format: "jpg" });
    expect(checkFile("diseño.cdr", 1)).toEqual({ ok: true, format: "cdr" });
    expect(checkFile("arte.ai", 1)).toEqual({ ok: true, format: "ai" });
  });

  it("rejects unsupported or missing extensions", () => {
    expect(checkFile("carta.docx", 1)).toEqual({ ok: false, error: "unsupported" });
    expect(checkFile("sinextension", 1)).toEqual({ ok: false, error: "unsupported" });
    expect(checkFile("raro.constructor", 1)).toEqual({ ok: false, error: "unsupported" });
  });

  it("enforces the 50 MB limit", () => {
    expect(checkFile("a.png", 50 * MB)).toEqual({ ok: true, format: "png" });
    expect(checkFile("a.png", 50 * MB + 1)).toEqual({ ok: false, error: "too-large" });
  });
});

describe("resolution", () => {
  const png = (widthPx: number): DesignAsset => ({
    kind: "image",
    fileName: "a.png",
    format: "png",
    src: "blob:x",
    widthPx,
    heightPx: widthPx,
  });

  it("computes effective DPI", () => {
    expect(effectiveDpi(600, 3)).toBe(200);
  });

  it("flags raster images below 150 DPI only", () => {
    expect(isLowResolution(png(300), 3)).toBe(true);
    expect(isLowResolution(png(600), 3)).toBe(false);
    expect(isLowResolution({ ...png(10), format: "svg" }, 3)).toBe(false);
    expect(isLowResolution(null, 3)).toBe(false);
    expect(
      isLowResolution({ kind: "placeholder", fileName: "a.cdr", format: "cdr", reason: "cdr" }, 3),
    ).toBe(false);
  });
});
```

`src/lib/design-file/load-design.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { loadDesign } from "./load-design";

describe("loadDesign", () => {
  it("returns a CDR placeholder without trying to render", async () => {
    const file = new File(["x"], "logo.cdr");
    await expect(loadDesign(file, "cdr")).resolves.toEqual({
      kind: "placeholder",
      fileName: "logo.cdr",
      format: "cdr",
      reason: "cdr",
    });
  });
});
```

- [ ] **Step 2: Run them and confirm they fail**

Run: `pnpm test`
Expected: FAIL, cannot resolve `./check-file` and `./load-design`.

- [ ] **Step 3: Create `src/lib/design-file/types.ts`**

```ts
export type DesignFormat = "pdf" | "ai" | "png" | "jpg" | "svg" | "cdr";

export type PlaceholderReason = "cdr" | "ai-no-pdf" | "unreadable";

export type DesignAsset =
  | {
      kind: "image";
      fileName: string;
      format: DesignFormat;
      src: string;
      widthPx: number;
      heightPx: number;
      physicalSizeIn?: { width: number; height: number };
      pageCount?: number;
    }
  | {
      kind: "placeholder";
      fileName: string;
      format: DesignFormat;
      reason: PlaceholderReason;
    };
```

- [ ] **Step 4: Create `src/lib/design-file/check-file.ts`**

```ts
import { MAX_FILE_BYTES, MIN_PRINT_DPI } from "@/lib/configurator/options";
import type { DesignAsset, DesignFormat } from "./types";

const FORMATS_BY_EXTENSION = new Map<string, DesignFormat>([
  ["pdf", "pdf"],
  ["ai", "ai"],
  ["png", "png"],
  ["jpg", "jpg"],
  ["jpeg", "jpg"],
  ["svg", "svg"],
  ["cdr", "cdr"],
]);

export const ACCEPT_ATTR = ".pdf,.png,.jpg,.jpeg,.svg,.ai,.cdr";

export type FileError = "unsupported" | "too-large";

export type FileCheck = { ok: true; format: DesignFormat } | { ok: false; error: FileError };

export function checkFile(name: string, sizeBytes: number): FileCheck {
  const dot = name.lastIndexOf(".");
  const format = dot === -1 ? undefined : FORMATS_BY_EXTENSION.get(name.slice(dot + 1).toLowerCase());
  if (!format) return { ok: false, error: "unsupported" };
  if (sizeBytes > MAX_FILE_BYTES) return { ok: false, error: "too-large" };
  return { ok: true, format };
}

export function effectiveDpi(widthPx: number, labelWidthIn: number): number {
  return widthPx / labelWidthIn;
}

export function isLowResolution(asset: DesignAsset | null, labelWidthIn: number): boolean {
  if (asset?.kind !== "image") return false;
  if (asset.format !== "png" && asset.format !== "jpg") return false;
  return effectiveDpi(asset.widthPx, labelWidthIn) < MIN_PRINT_DPI;
}
```

- [ ] **Step 5: Install pdf.js and find the worker file**

```bash
pnpm add pdfjs-dist
ls node_modules/pdfjs-dist/build/ | grep worker
```

Expected: `pdf.worker.min.mjs` is listed. If the name differs, use the listed `.min.mjs` worker name in Step 7.

- [ ] **Step 6: Create `src/lib/design-file/load-image.ts`**

```ts
import type { DesignAsset } from "./types";

export async function loadImage(file: File, format: "png" | "jpg" | "svg"): Promise<DesignAsset> {
  const src = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Image failed to load"));
      el.src = src;
    });
    // SVGs without width/height report 0; fall back to a square so layout still works.
    return {
      kind: "image",
      fileName: file.name,
      format,
      src,
      widthPx: img.naturalWidth || 1000,
      heightPx: img.naturalHeight || 1000,
    };
  } catch {
    URL.revokeObjectURL(src);
    return { kind: "placeholder", fileName: file.name, format, reason: "unreadable" };
  }
}
```

- [ ] **Step 7: Create `src/lib/design-file/load-pdf.ts`**

```ts
import type { DesignAsset } from "./types";

const POINTS_PER_INCH = 72;
const MAX_RENDER_PX = 2400;

export async function loadPdf(file: File, format: "pdf" | "ai"): Promise<DesignAsset> {
  try {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url,
    ).toString();

    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(4, MAX_RENDER_PX / Math.max(base.width, base.height));
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    // Transparent background so clear BOPP can show the product behind the art.
    await page.render({ canvas, viewport, background: "rgba(0,0,0,0)" }).promise;

    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), "image/png"),
    );
    const asset: DesignAsset = {
      kind: "image",
      fileName: file.name,
      format,
      src: URL.createObjectURL(blob),
      widthPx: canvas.width,
      heightPx: canvas.height,
      physicalSizeIn: {
        width: base.width / POINTS_PER_INCH,
        height: base.height / POINTS_PER_INCH,
      },
      pageCount: doc.numPages,
    };
    await doc.destroy();
    return asset;
  } catch {
    return {
      kind: "placeholder",
      fileName: file.name,
      format,
      reason: format === "ai" ? "ai-no-pdf" : "unreadable",
    };
  }
}
```

If `npx tsc --noEmit` reports that `canvas` is not a known render parameter, open `node_modules/pdfjs-dist/types/src/display/api.d.ts`, find `RenderParameters`, and pass `canvasContext: canvas.getContext("2d")!` instead of (or alongside) `canvas`, matching the declared type.

- [ ] **Step 8: Create `src/lib/design-file/load-design.ts`**

```ts
import { loadImage } from "./load-image";
import { loadPdf } from "./load-pdf";
import type { DesignAsset, DesignFormat } from "./types";

export async function loadDesign(file: File, format: DesignFormat): Promise<DesignAsset> {
  switch (format) {
    case "png":
    case "jpg":
    case "svg":
      return loadImage(file, format);
    case "pdf":
    case "ai":
      return loadPdf(file, format);
    case "cdr":
      return { kind: "placeholder", fileName: file.name, format, reason: "cdr" };
  }
}
```

- [ ] **Step 9: Run tests and confirm they pass**

Run: `pnpm test`
Expected: PASS. (The PDF and image loaders need a browser. The e2e test in Task 11 covers them.)

- [ ] **Step 10: Verify**

Run: `pnpm format && pnpm lint && npx tsc --noEmit`
Expected: no errors.

---

### Task 5: Configurator state

**Files:**
- Create: `src/lib/configurator/state.ts`, `src/components/configurator/use-configurator.ts`
- Test: `src/lib/configurator/state.test.ts`

**Interfaces:**
- Consumes: `DEFAULT_CONFIG` (options), `clampSizeIn`, `applyShapeRule` (units), `calculatePrice`, `PriceBreakdown` (pricing), `DesignAsset` (design-file/types), `FileError`, `checkFile` (check-file), `loadDesign`.
- Produces:
  - `interface ConfiguratorState { config: LabelConfig; asset: DesignAsset | null; fileError: FileError | null; loadingFile: boolean; showGuides: boolean }`
  - `type ConfiguratorAction` (union below)
  - `initialState: ConfiguratorState`
  - `configuratorReducer(state, action): ConfiguratorState`
  - `useConfigurator(): { state: ConfiguratorState; dispatch: React.Dispatch<ConfiguratorAction>; uploadFile: (file: File) => Promise<void>; price: PriceBreakdown }`

- [ ] **Step 1: Write the failing test** `src/lib/configurator/state.test.ts`

```ts
import { describe, expect, it } from "vitest";
import type { DesignAsset } from "@/lib/design-file/types";
import { configuratorReducer, initialState } from "./state";

const image = (extra: Partial<Extract<DesignAsset, { kind: "image" }>> = {}): DesignAsset => ({
  kind: "image",
  fileName: "a.png",
  format: "png",
  src: "blob:x",
  widthPx: 1000,
  heightPx: 500,
  ...extra,
});

describe("configuratorReducer", () => {
  it("sets height equal to width when switching to circle", () => {
    const s = configuratorReducer(initialState, { type: "setShape", shape: "circle" });
    expect(s.config.widthIn).toBe(3);
    expect(s.config.heightIn).toBe(3);
  });

  it("keeps circles square when the height changes", () => {
    const circle = configuratorReducer(initialState, { type: "setShape", shape: "circle" });
    const s = configuratorReducer(circle, { type: "setHeight", heightIn: 5 });
    expect(s.config).toMatchObject({ widthIn: 5, heightIn: 5 });
  });

  it("clamps sizes", () => {
    const s = configuratorReducer(initialState, { type: "setWidth", widthIn: 20 });
    expect(s.config.widthIn).toBe(12);
  });

  it("uses a PDF's physical size", () => {
    const s = configuratorReducer(initialState, {
      type: "assetLoaded",
      asset: image({ format: "pdf", physicalSizeIn: { width: 4, height: 6 } }),
    });
    expect(s.config).toMatchObject({ widthIn: 4, heightIn: 6 });
  });

  it("keeps width and follows the image's aspect ratio otherwise", () => {
    const s = configuratorReducer(initialState, { type: "assetLoaded", asset: image() });
    expect(s.config).toMatchObject({ widthIn: 3, heightIn: 1.5 });
  });

  it("keeps the size for placeholders and clears errors", () => {
    const rejected = configuratorReducer(initialState, { type: "fileRejected", error: "too-large" });
    const s = configuratorReducer(rejected, {
      type: "assetLoaded",
      asset: { kind: "placeholder", fileName: "a.cdr", format: "cdr", reason: "cdr" },
    });
    expect(s.config).toMatchObject({ widthIn: 3, heightIn: 2 });
    expect(s.fileError).toBeNull();
    expect(s.loadingFile).toBe(false);
  });

  it("does not change stored inches when the unit changes", () => {
    const s = configuratorReducer(initialState, { type: "setUnit", unit: "cm" });
    expect(s.config).toMatchObject({ unit: "cm", widthIn: 3, heightIn: 2 });
  });

  it("tracks loading and rejection", () => {
    const loading = configuratorReducer(initialState, { type: "fileLoading" });
    expect(loading.loadingFile).toBe(true);
    const rejected = configuratorReducer(loading, { type: "fileRejected", error: "unsupported" });
    expect(rejected).toMatchObject({ loadingFile: false, fileError: "unsupported" });
  });
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `pnpm test`
Expected: FAIL, cannot resolve `./state`.

- [ ] **Step 3: Create `src/lib/configurator/state.ts`**

```ts
import type { FileError } from "@/lib/design-file/check-file";
import type { DesignAsset } from "@/lib/design-file/types";
import { DEFAULT_CONFIG } from "./options";
import type {
  BackdropId,
  FinishId,
  LabelConfig,
  MaterialId,
  Quantity,
  ShapeId,
  Unit,
} from "./types";
import { applyShapeRule, clampSizeIn } from "./units";

export interface ConfiguratorState {
  config: LabelConfig;
  asset: DesignAsset | null;
  fileError: FileError | null;
  loadingFile: boolean;
  showGuides: boolean;
}

export type ConfiguratorAction =
  | { type: "setMaterial"; material: MaterialId }
  | { type: "setFinish"; finish: FinishId }
  | { type: "setShape"; shape: ShapeId }
  | { type: "setWidth"; widthIn: number }
  | { type: "setHeight"; heightIn: number }
  | { type: "setSize"; widthIn: number; heightIn: number }
  | { type: "setUnit"; unit: Unit }
  | { type: "setQuantity"; quantity: Quantity }
  | { type: "setBackdrop"; backdrop: BackdropId }
  | { type: "toggleGuides" }
  | { type: "fileLoading" }
  | { type: "fileRejected"; error: FileError }
  | { type: "assetLoaded"; asset: DesignAsset };

export const initialState: ConfiguratorState = {
  config: DEFAULT_CONFIG,
  asset: null,
  fileError: null,
  loadingFile: false,
  showGuides: true,
};

function withSize(
  config: LabelConfig,
  widthIn: number,
  heightIn: number,
  changed: "width" | "height",
): LabelConfig {
  const size = applyShapeRule(
    clampSizeIn(widthIn).value,
    clampSizeIn(heightIn).value,
    config.shape,
    changed,
  );
  return { ...config, ...size };
}

export function configuratorReducer(
  state: ConfiguratorState,
  action: ConfiguratorAction,
): ConfiguratorState {
  const { config } = state;
  switch (action.type) {
    case "setMaterial":
      return { ...state, config: { ...config, material: action.material } };
    case "setFinish":
      return { ...state, config: { ...config, finish: action.finish } };
    case "setShape": {
      const next = { ...config, shape: action.shape };
      return { ...state, config: withSize(next, next.widthIn, next.heightIn, "width") };
    }
    case "setWidth":
      return { ...state, config: withSize(config, action.widthIn, config.heightIn, "width") };
    case "setHeight":
      return { ...state, config: withSize(config, config.widthIn, action.heightIn, "height") };
    case "setSize":
      return { ...state, config: withSize(config, action.widthIn, action.heightIn, "width") };
    case "setUnit":
      return { ...state, config: { ...config, unit: action.unit } };
    case "setQuantity":
      return { ...state, config: { ...config, quantity: action.quantity } };
    case "setBackdrop":
      return { ...state, config: { ...config, backdrop: action.backdrop } };
    case "toggleGuides":
      return { ...state, showGuides: !state.showGuides };
    case "fileLoading":
      return { ...state, loadingFile: true, fileError: null };
    case "fileRejected":
      return { ...state, loadingFile: false, fileError: action.error };
    case "assetLoaded": {
      const { asset } = action;
      let next = config;
      if (asset.kind === "image") {
        next = asset.physicalSizeIn
          ? withSize(config, asset.physicalSizeIn.width, asset.physicalSizeIn.height, "width")
          : withSize(
              config,
              config.widthIn,
              (config.widthIn * asset.heightPx) / asset.widthPx,
              "width",
            );
      }
      return { ...state, asset, config: next, fileError: null, loadingFile: false };
    }
  }
}
```

- [ ] **Step 4: Run tests and confirm they pass**

Run: `pnpm test`
Expected: PASS.

- [ ] **Step 5: Create `src/components/configurator/use-configurator.ts`**

```ts
"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
import { calculatePrice } from "@/lib/configurator/pricing";
import { configuratorReducer, initialState } from "@/lib/configurator/state";
import { checkFile } from "@/lib/design-file/check-file";
import { loadDesign } from "@/lib/design-file/load-design";
import type { DesignAsset } from "@/lib/design-file/types";

function revoke(asset: DesignAsset | null) {
  if (asset?.kind === "image") URL.revokeObjectURL(asset.src);
}

export function useConfigurator() {
  const [state, dispatch] = useReducer(configuratorReducer, initialState);
  const assetRef = useRef<DesignAsset | null>(null);

  useEffect(() => {
    const previous = assetRef.current;
    assetRef.current = state.asset;
    if (previous && previous !== state.asset) revoke(previous);
  }, [state.asset]);

  useEffect(() => () => revoke(assetRef.current), []);

  const uploadFile = useCallback(async (file: File) => {
    const check = checkFile(file.name, file.size);
    if (!check.ok) {
      dispatch({ type: "fileRejected", error: check.error });
      return;
    }
    dispatch({ type: "fileLoading" });
    const asset = await loadDesign(file, check.format);
    dispatch({ type: "assetLoaded", asset });
  }, []);

  const price = useMemo(() => calculatePrice(state.config), [state.config]);

  return { state, dispatch, uploadFile, price };
}
```

- [ ] **Step 6: Verify**

Run: `pnpm format && pnpm lint && npx tsc --noEmit && pnpm test`
Expected: no errors, all tests pass.

---

### Task 6: Route, layout and option pickers

**Files:**
- Create: `src/app/configurador/page.tsx`, `src/components/configurator/configurator.tsx`, `src/components/configurator/choice-group.tsx`, `src/components/configurator/size-picker.tsx`, `src/components/configurator/options-panel.tsx`
- Modify: `src/app/page.tsx` (link "Comenzar" to `/configurador`)
- Generated by shadcn: `src/components/ui/badge.tsx`, `src/components/ui/dialog.tsx`, `src/components/ui/input.tsx`

**Interfaces:**
- Consumes: `useConfigurator`, `ConfiguratorState`, `ConfiguratorAction`, catalog constants, `findChoice`, `QUANTITY_DISCOUNTS`, units helpers.
- Produces:
  - `ChoiceGroup<T extends string | number>(props: { title: string; help?: string; options: readonly { id: T; label: string }[]; value: T; onChange: (id: T) => void; className?: string })`
  - `SizePicker(props: { config: LabelConfig; dispatch: React.Dispatch<ConfiguratorAction> })`
  - `OptionsPanel(props: { state: ConfiguratorState; dispatch: React.Dispatch<ConfiguratorAction>; onFile: (file: File) => void })`
  - `Configurator()` (client component, no props)

- [ ] **Step 1: Install shadcn components**

```bash
pnpm dlx shadcn@latest add badge dialog input
```

Then open `src/components/ui/dialog.tsx` and confirm it exports `Dialog`, `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogDescription`, `DialogFooter`, and that `Dialog` accepts `open` and `onOpenChange`. Later tasks use those names. If a name differs, use the exported name.

- [ ] **Step 2: Create `src/components/configurator/choice-group.tsx`**

```tsx
"use client";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ChoiceGroupProps<T extends string | number> {
  title: string;
  help?: string;
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
  className?: string;
}

export function ChoiceGroup<T extends string | number>({
  title,
  help,
  options,
  value,
  onChange,
  className,
}: ChoiceGroupProps<T>) {
  return (
    <fieldset className={cn("space-y-2", className)}>
      <legend className="text-muted-foreground mb-2 text-xs font-semibold tracking-wide uppercase">
        {title}
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <Button
            key={String(option.id)}
            type="button"
            size="sm"
            variant={option.id === value ? "default" : "outline"}
            aria-pressed={option.id === value}
            onClick={() => onChange(option.id)}
          >
            {option.label}
          </Button>
        ))}
      </div>
      {help ? <p className="text-muted-foreground text-xs">{help}</p> : null}
    </fieldset>
  );
}
```

- [ ] **Step 3: Create `src/components/configurator/size-picker.tsx`**

The input keeps its own draft text while typing and commits on blur or Enter. The parent re-mounts it via `key` whenever the stored value or unit changes, so the draft always resets to the real value.

```tsx
"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SIZE_LIMITS_IN, SIZE_PRESETS_IN } from "@/lib/configurator/options";
import type { ConfiguratorAction } from "@/lib/configurator/state";
import type { LabelConfig, Unit } from "@/lib/configurator/types";
import { clampSizeIn, formatLength, fromUnit, toUnit } from "@/lib/configurator/units";
import { ChoiceGroup } from "./choice-group";

const display = (valueIn: number, unit: Unit) => String(Number(toUnit(valueIn, unit).toFixed(2)));

interface SizeInputProps {
  id: string;
  label: string;
  valueIn: number;
  unit: Unit;
  onCommit: (text: string) => number | null;
}

function SizeInput({ id, label, valueIn, unit, onCommit }: SizeInputProps) {
  const [draft, setDraft] = useState(display(valueIn, unit));
  const commit = () => {
    const committed = onCommit(draft);
    setDraft(display(committed ?? valueIn, unit));
  };
  return (
    <div className="flex-1 space-y-1">
      <label htmlFor={id} className="text-xs font-medium">
        {label} ({unit})
      </label>
      <Input
        id={id}
        inputMode="decimal"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
        }}
      />
    </div>
  );
}

interface SizePickerProps {
  config: LabelConfig;
  dispatch: React.Dispatch<ConfiguratorAction>;
}

export function SizePicker({ config, dispatch }: SizePickerProps) {
  const [hint, setHint] = useState<string | null>(null);
  const isCircle = config.shape === "circle";

  const commit = (field: "width" | "height", text: string): number | null => {
    const parsed = Number.parseFloat(text.replace(",", "."));
    if (!Number.isFinite(parsed)) return null;
    const { value, clamped } = clampSizeIn(fromUnit(parsed, config.unit));
    setHint(
      clamped
        ? `El tamaño debe estar entre ${formatLength(SIZE_LIMITS_IN.min, config.unit)} y ${formatLength(SIZE_LIMITS_IN.max, config.unit)}.`
        : null,
    );
    dispatch(field === "width" ? { type: "setWidth", widthIn: value } : { type: "setHeight", heightIn: value });
    return value;
  };

  return (
    <fieldset className="space-y-3">
      <legend className="text-muted-foreground mb-2 text-xs font-semibold tracking-wide uppercase">
        Tamaño
      </legend>
      <div className="flex gap-3">
        <SizeInput
          key={`w-${config.widthIn}-${config.unit}`}
          id="size-width"
          label={isCircle ? "Diámetro" : "Ancho"}
          valueIn={config.widthIn}
          unit={config.unit}
          onCommit={(text) => commit("width", text)}
        />
        {isCircle ? null : (
          <SizeInput
            key={`h-${config.heightIn}-${config.unit}`}
            id="size-height"
            label="Alto"
            valueIn={config.heightIn}
            unit={config.unit}
            onCommit={(text) => commit("height", text)}
          />
        )}
      </div>
      {hint ? <p className="text-xs text-amber-600 dark:text-amber-400">{hint}</p> : null}
      <div className="flex flex-wrap gap-2">
        {SIZE_PRESETS_IN.map((p) => (
          <Button
            key={`${p.widthIn}x${p.heightIn}`}
            type="button"
            size="xs"
            variant="ghost"
            onClick={() => {
              setHint(null);
              dispatch({ type: "setSize", widthIn: p.widthIn, heightIn: p.heightIn });
            }}
          >
            {p.widthIn} × {p.heightIn} in
          </Button>
        ))}
      </div>
      <ChoiceGroup
        title="Unidad"
        options={[
          { id: "in" as const, label: "Pulgadas" },
          { id: "cm" as const, label: "Centímetros" },
        ]}
        value={config.unit}
        onChange={(unit) => dispatch({ type: "setUnit", unit })}
      />
      <p className="text-muted-foreground text-xs">
        Medidas de {formatLength(SIZE_LIMITS_IN.min, config.unit)} a{" "}
        {formatLength(SIZE_LIMITS_IN.max, config.unit)} por lado.
      </p>
    </fieldset>
  );
}
```

- [ ] **Step 4: Create `src/components/configurator/options-panel.tsx`**

```tsx
"use client";

import { FINISHES, MATERIALS, QUANTITY_STEPS, SHAPES, findChoice } from "@/lib/configurator/options";
import { QUANTITY_DISCOUNTS } from "@/lib/configurator/pricing";
import type { ConfiguratorAction, ConfiguratorState } from "@/lib/configurator/state";
import { ChoiceGroup } from "./choice-group";
import { SizePicker } from "./size-picker";

const QUANTITY_OPTIONS = QUANTITY_STEPS.map((q) => ({ id: q, label: q.toLocaleString("es-MX") }));

interface OptionsPanelProps {
  state: ConfiguratorState;
  dispatch: React.Dispatch<ConfiguratorAction>;
  onFile: (file: File) => void;
}

export function OptionsPanel({ state, dispatch }: OptionsPanelProps) {
  const { config } = state;
  const discount = Math.round(QUANTITY_DISCOUNTS[config.quantity] * 100);

  return (
    <div className="space-y-7">
      <ChoiceGroup
        title="Material"
        options={MATERIALS}
        value={config.material}
        help={findChoice(MATERIALS, config.material).help}
        onChange={(material) => dispatch({ type: "setMaterial", material })}
      />
      <ChoiceGroup
        title="Acabado"
        options={FINISHES}
        value={config.finish}
        help={findChoice(FINISHES, config.finish).help}
        onChange={(finish) => dispatch({ type: "setFinish", finish })}
      />
      <ChoiceGroup
        title="Forma"
        options={SHAPES}
        value={config.shape}
        help={findChoice(SHAPES, config.shape).help}
        onChange={(shape) => dispatch({ type: "setShape", shape })}
      />
      <SizePicker config={config} dispatch={dispatch} />
      <ChoiceGroup
        title="Cantidad"
        options={QUANTITY_OPTIONS}
        value={config.quantity}
        help={discount > 0 ? `Descuento por volumen: ${discount}%` : "Sin descuento por volumen."}
        onChange={(quantity) => dispatch({ type: "setQuantity", quantity })}
      />
    </div>
  );
}
```

`onFile` is accepted now and wired to the file drop in Task 7.

- [ ] **Step 5: Create `src/components/configurator/configurator.tsx`**

```tsx
"use client";

import { OptionsPanel } from "./options-panel";
import { useConfigurator } from "./use-configurator";

export function Configurator() {
  const { state, dispatch, uploadFile } = useConfigurator();

  return (
    <div className="mx-auto grid w-full max-w-7xl flex-1 gap-6 p-4 lg:grid-cols-[1.4fr_1fr] lg:p-8">
      <div className="bg-muted/30 h-[45vh] rounded-xl border lg:sticky lg:top-8 lg:h-[calc(100vh-4rem)]" />
      <div className="flex flex-col gap-6">
        <OptionsPanel state={state} dispatch={dispatch} onFile={uploadFile} />
      </div>
    </div>
  );
}
```

(The empty box is replaced by the preview in Task 8.)

- [ ] **Step 6: Create `src/app/configurador/page.tsx`**

```tsx
import type { Metadata } from "next";
import Link from "next/link";
import { Configurator } from "@/components/configurator/configurator";
import { ModeToggle } from "@/components/mode-toggle";

export const metadata: Metadata = {
  title: "Configura tu etiqueta · EtiquetaYa",
  description: "Sube tu diseño, elige material, acabado, forma y tamaño, y ve tu etiqueta al instante.",
};

export default function ConfiguradorPage() {
  return (
    <>
      <header className="flex items-center justify-between border-b px-4 py-3 lg:px-8">
        <Link href="/" className="text-lg font-semibold tracking-tight">
          EtiquetaYa
        </Link>
        <ModeToggle />
      </header>
      <main className="flex flex-1 flex-col">
        <Configurator />
      </main>
    </>
  );
}
```

- [ ] **Step 7: Link the homepage button** in `src/app/page.tsx`

Replace:

```tsx
import { Button } from "@/components/ui/button";
```

with:

```tsx
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
```

and replace `<Button>Comenzar</Button>` with:

```tsx
<Link href="/configurador" className={buttonVariants()}>
  Comenzar
</Link>
```

- [ ] **Step 8: Verify in the browser**

Run: `pnpm dev`, open http://localhost:3000, click "Comenzar".
Expected: `/configurador` shows the empty preview box and the option groups. Clicking options highlights them and updates the help line. "Círculo" hides the height field and the label becomes "Diámetro". Typing `20` in Ancho and pressing Enter snaps to 12 and shows the hint. Switching to Centímetros shows `7.62` for a 3 in width. Check a phone-width window: the panel stacks below the box.

- [ ] **Step 9: Verify**

Run: `pnpm format && pnpm lint && npx tsc --noEmit && pnpm test && pnpm build`
Expected: all pass.

---

### Task 7: File drop

**Files:**
- Create: `src/components/configurator/messages.ts`, `src/components/configurator/file-drop.tsx`
- Modify: `src/components/configurator/options-panel.tsx`

**Interfaces:**
- Consumes: `ACCEPT_ATTR`, `FileError`, `isLowResolution`, `DesignAsset`, `PlaceholderReason`.
- Produces:
  - `FILE_ERROR_MESSAGES: Record<FileError, string>`
  - `PLACEHOLDER_TIPS: Record<PlaceholderReason, string>` (long, for the panel)
  - `PLACEHOLDER_SHORT: Record<PlaceholderReason, string>` (short, drawn in the preview)
  - `FileDrop(props: { asset: DesignAsset | null; fileError: FileError | null; loading: boolean; widthIn: number; onFile: (file: File) => void })`

- [ ] **Step 1: Create `src/components/configurator/messages.ts`**

```ts
import type { FileError } from "@/lib/design-file/check-file";
import type { PlaceholderReason } from "@/lib/design-file/types";

export const FILE_ERROR_MESSAGES: Record<FileError, string> = {
  unsupported: "Formato no soportado. Usa PDF, PNG, JPG, SVG, AI o CDR.",
  "too-large": "El archivo pesa más de 50 MB. Intenta con una versión más ligera.",
};

export const PLACEHOLDER_TIPS: Record<PlaceholderReason, string> = {
  cdr: "Recibimos tu archivo CDR, pero no podemos mostrar su vista previa. Exporta a PDF desde CorelDRAW (Archivo → Exportar → PDF) para verla al instante. Revisaremos tu archivo antes de imprimir.",
  "ai-no-pdf":
    "No pudimos mostrar tu archivo AI. Guárdalo con «Crear archivo compatible con PDF» activado, o expórtalo a PDF.",
  unreadable: "No pudimos leer tu archivo. Revisa que no esté dañado ni protegido con contraseña.",
};

export const PLACEHOLDER_SHORT: Record<PlaceholderReason, string> = {
  cdr: "Exporta a PDF para ver tu etiqueta",
  "ai-no-pdf": "Guarda con compatibilidad PDF",
  unreadable: "No pudimos leer tu archivo",
};
```

- [ ] **Step 2: Create `src/components/configurator/file-drop.tsx`**

```tsx
"use client";

import { UploadIcon } from "lucide-react";
import { useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { ACCEPT_ATTR, isLowResolution, type FileError } from "@/lib/design-file/check-file";
import type { DesignAsset } from "@/lib/design-file/types";
import { cn } from "@/lib/utils";
import { FILE_ERROR_MESSAGES, PLACEHOLDER_TIPS } from "./messages";

interface FileDropProps {
  asset: DesignAsset | null;
  fileError: FileError | null;
  loading: boolean;
  widthIn: number;
  onFile: (file: File) => void;
}

export function FileDrop({ asset, fileError, loading, widthIn, onFile }: FileDropProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  return (
    <div className="space-y-2">
      <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">Tu diseño</p>
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files[0];
          if (file) onFile(file);
        }}
        className={cn(
          "hover:border-primary focus-visible:ring-ring/50 flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed p-5 text-center transition-colors outline-none focus-visible:ring-3",
          dragging && "border-primary bg-primary/5",
        )}
      >
        <UploadIcon className="text-muted-foreground size-6" />
        <p className="text-sm">
          Arrastra tu diseño aquí o <span className="font-medium underline">elige un archivo</span>
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
          <Badge variant="secondary">Vista previa al instante</Badge>
          <span className="font-medium">PDF · PNG · SVG · JPG</span>
        </div>
        <p className="text-muted-foreground text-xs">
          También aceptamos AI y CDR (sin vista previa garantizada). Máximo 50 MB.
        </p>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT_ATTR}
        className="sr-only"
        data-testid="file-input"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          e.target.value = "";
        }}
      />
      <div aria-live="polite" className="space-y-1 text-xs">
        {loading ? <p className="text-muted-foreground">Cargando tu archivo…</p> : null}
        {fileError ? <p className="text-destructive">{FILE_ERROR_MESSAGES[fileError]}</p> : null}
        {asset && !loading ? (
          <p>
            Archivo: <span className="font-medium">{asset.fileName}</span>
          </p>
        ) : null}
        {asset?.kind === "placeholder" ? (
          <p className="text-amber-700 dark:text-amber-400">{PLACEHOLDER_TIPS[asset.reason]}</p>
        ) : null}
        {asset?.kind === "image" && (asset.pageCount ?? 1) > 1 ? (
          <p className="text-muted-foreground">Tu PDF tiene varias páginas; usamos la primera.</p>
        ) : null}
        {isLowResolution(asset, widthIn) ? (
          <p className="text-amber-700 dark:text-amber-400">
            Tu imagen puede verse pixelada a este tamaño. Usa una imagen más grande o un PDF.
          </p>
        ) : null}
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Add the file drop to the options panel**

In `src/components/configurator/options-panel.tsx`, add the import:

```tsx
import { FileDrop } from "./file-drop";
```

change the signature to use `onFile`:

```tsx
export function OptionsPanel({ state, dispatch, onFile }: OptionsPanelProps) {
```

and insert as the first child of the `<div className="space-y-7">`:

```tsx
<FileDrop
  asset={state.asset}
  fileError={state.fileError}
  loading={state.loadingFile}
  widthIn={config.widthIn}
  onFile={onFile}
/>
```

- [ ] **Step 4: Verify in the browser**

Run: `pnpm dev`, open `/configurador`.
Expected: dropping a PDF shows "Archivo: …" and its page size fills the size fields. Dropping a `.docx` shows the unsupported message. Renaming any file to `.cdr` and dropping it shows the CDR tip. A 300 px wide PNG at 3 in shows the pixelation warning. Open the browser console: no pdf.js worker errors. If the worker fails to load under Turbopack, copy `node_modules/pdfjs-dist/build/pdf.worker.min.mjs` to `public/pdf.worker.min.mjs` and set `workerSrc = "/pdf.worker.min.mjs"` in `load-pdf.ts`.

- [ ] **Step 5: Verify**

Run: `pnpm format && pnpm lint && npx tsc --noEmit && pnpm test && pnpm build`
Expected: all pass.

---

### Task 8: Live preview

**Files:**
- Create: `src/components/configurator/material-looks.ts`, `src/components/configurator/use-animated-number.ts`, `src/components/configurator/preview-stage.tsx`, `src/components/configurator/preview-panel.tsx`
- Modify: `src/app/globals.css` (shine animation), `src/components/configurator/configurator.tsx`

**Interfaces:**
- Consumes: `LabelConfig`, `MaterialId`, `BACKDROPS`, `shapePath`, `formatLength`, `DesignAsset`, `PLACEHOLDER_SHORT`, `ConfiguratorState`, `ConfiguratorAction`.
- Produces:
  - `MATERIAL_LOOKS: Record<MaterialId, MaterialLook>`, `BASE_FILLS`
  - `useAnimatedNumber(target: number, durationMs?: number): number`
  - `PreviewStage(props: { config: LabelConfig; asset: DesignAsset | null; showGuides: boolean })`
  - `PreviewPanel(props: { state: ConfiguratorState; dispatch: React.Dispatch<ConfiguratorAction>; className?: string })`, which Task 10 extends with the 3D button.

- [ ] **Step 1: Create `src/components/configurator/material-looks.ts`**

```ts
import type { MaterialId } from "@/lib/configurator/types";

export interface MaterialLook {
  base: "paper" | "white" | "clear" | "metal";
  saturation: number;
  grain: boolean;
  shine: boolean;
  artOpacity: number;
  blend: "normal" | "multiply";
}

export const MATERIAL_LOOKS: Record<MaterialId, MaterialLook> = {
  "coated-matte": { base: "paper", saturation: 0.85, grain: true, shine: false, artOpacity: 1, blend: "normal" },
  "coated-gloss": { base: "paper", saturation: 1.15, grain: false, shine: true, artOpacity: 1, blend: "normal" },
  "bopp-white": { base: "white", saturation: 1.05, grain: false, shine: false, artOpacity: 1, blend: "normal" },
  "bopp-clear": { base: "clear", saturation: 1, grain: false, shine: true, artOpacity: 0.92, blend: "normal" },
  "bopp-metallic": { base: "metal", saturation: 1, grain: false, shine: true, artOpacity: 1, blend: "multiply" },
};

export const BASE_FILLS: Record<Exclude<MaterialLook["base"], "metal">, string> = {
  paper: "#fbfaf6",
  white: "#ffffff",
  clear: "rgba(255,255,255,0.08)",
};
```

- [ ] **Step 2: Create `src/components/configurator/use-animated-number.ts`**

```ts
"use client";

import { useEffect, useRef, useState } from "react";

export function useAnimatedNumber(target: number, durationMs = 150): number {
  const [value, setValue] = useState(target);
  const currentRef = useRef(target);

  useEffect(() => {
    const from = currentRef.current;
    if (from === target) return;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - (1 - t) ** 3;
      const next = from + (target - from) * eased;
      currentRef.current = next;
      setValue(next);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, durationMs]);

  return value;
}
```

- [ ] **Step 3: Add the shine animation** to the end of `src/app/globals.css`

```css
@keyframes label-shine-sweep {
  0%,
  100% {
    transform: translateX(-35%);
  }
  50% {
    transform: translateX(35%);
  }
}

.shine-auto {
  transform-box: fill-box;
  animation: label-shine-sweep 6s ease-in-out infinite;
}

@media (prefers-reduced-motion: reduce) {
  .shine-auto {
    animation: none;
  }
}
```

- [ ] **Step 4: Create `src/components/configurator/preview-stage.tsx`**

```tsx
"use client";

import { useId, useState } from "react";
import type { LabelConfig } from "@/lib/configurator/types";
import { shapePath } from "@/lib/configurator/shape-path";
import { formatLength } from "@/lib/configurator/units";
import type { DesignAsset } from "@/lib/design-file/types";
import { BASE_FILLS, MATERIAL_LOOKS } from "./material-looks";
import { PLACEHOLDER_SHORT } from "./messages";
import { useAnimatedNumber } from "./use-animated-number";

const BACKDROP_GRADIENTS = {
  glass: ["#dfe9ec", "#f7fbfc"],
  amber: ["#6b3e1f", "#a8683a"],
  dark: ["#1f2326", "#3a4046"],
} as const;

interface PreviewStageProps {
  config: LabelConfig;
  asset: DesignAsset | null;
  showGuides: boolean;
}

export function PreviewStage({ config, asset, showGuides }: PreviewStageProps) {
  const w = useAnimatedNumber(config.widthIn);
  const h = useAnimatedNumber(config.heightIn);
  const uid = useId().replace(/[^a-zA-Z0-9-]/g, "");
  const [pointerX, setPointerX] = useState<number | null>(null);

  const margin = Math.max(0.6, Math.max(w, h) * 0.12);
  const fontSize = margin * 0.28;
  const viewW = w + margin * 2;
  const viewH = h + margin * 2;
  const x = margin;
  const y = margin;

  const look = MATERIAL_LOOKS[config.material];
  const laminated = config.finish === "laminated";
  const hasShine = laminated || look.shine;
  const isClear = config.material === "bopp-clear";
  const labelPath = shapePath(config.shape, w, h, x, y);
  const cut = 0.04;
  const cutPath = shapePath(config.shape, w + cut * 2, h + cut * 2, x - cut, y - cut);
  const id = (name: string) => `${uid}-${name}`;
  const [backdropFrom, backdropTo] = BACKDROP_GRADIENTS[config.backdrop];

  return (
    <svg
      viewBox={`0 0 ${viewW} ${viewH}`}
      className="h-full w-full touch-none select-none"
      role="img"
      aria-label={`Vista previa de tu etiqueta de ${formatLength(config.widthIn, config.unit)} por ${formatLength(config.heightIn, config.unit)}`}
      data-testid="preview-stage"
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        setPointerX((e.clientX - rect.left) / rect.width);
      }}
      onPointerLeave={() => setPointerX(null)}
    >
      <defs>
        <clipPath id={id("clip")}>
          <path d={labelPath} />
        </clipPath>
        <pattern id={id("checker")} width="0.4" height="0.4" patternUnits="userSpaceOnUse">
          <rect width="0.4" height="0.4" fill="#f4f3ef" />
          <rect width="0.2" height="0.2" fill="#e9e7e1" />
          <rect x="0.2" y="0.2" width="0.2" height="0.2" fill="#e9e7e1" />
        </pattern>
        <linearGradient id={id("backdrop")} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={backdropFrom} />
          <stop offset="0.5" stopColor={backdropTo} />
          <stop offset="1" stopColor={backdropFrom} />
        </linearGradient>
        <linearGradient id={id("metal")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8d939a" />
          <stop offset="0.3" stopColor="#e6e9ec" />
          <stop offset="0.55" stopColor="#9aa0a6" />
          <stop offset="0.8" stopColor="#f3f4f5" />
          <stop offset="1" stopColor="#8a9096" />
        </linearGradient>
        <linearGradient id={id("shine")} x1="0" y1="0" x2="1" y2="0.35">
          <stop offset="0.42" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="0.58" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={id("sample")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff7a45" />
          <stop offset="1" stopColor="#ffc24b" />
        </linearGradient>
        <filter id={id("material")}>
          <feColorMatrix type="saturate" values={String(look.saturation)} />
        </filter>
        <filter id={id("grain")} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="40" numOctaves="2" seed="3" />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <filter id={id("shadow")} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation={Math.max(w, h) * 0.015} />
        </filter>
      </defs>

      <rect width={viewW} height={viewH} fill={isClear ? `url(#${id("backdrop")})` : `url(#${id("checker")})`} />

      {isClear ? null : (
        <path
          d={labelPath}
          fill="#000"
          opacity={0.18}
          transform={`translate(${w * 0.01} ${h * 0.02})`}
          filter={`url(#${id("shadow")})`}
        />
      )}

      <g clipPath={`url(#${id("clip")})`}>
        <rect
          x={x}
          y={y}
          width={w}
          height={h}
          fill={look.base === "metal" ? `url(#${id("metal")})` : BASE_FILLS[look.base]}
        />
        <g
          filter={`url(#${id("material")})`}
          opacity={look.artOpacity}
          style={{ mixBlendMode: look.blend }}
        >
          <DesignLayer asset={asset} x={x} y={y} w={w} h={h} sampleFill={`url(#${id("sample")})`} />
        </g>
        {look.grain ? (
          <rect
            x={x}
            y={y}
            width={w}
            height={h}
            filter={`url(#${id("grain")})`}
            opacity={0.08}
            style={{ mixBlendMode: "multiply" }}
          />
        ) : null}
        {laminated ? <rect x={x} y={y} width={w} height={h} fill="#fff" opacity={0.06} /> : null}
        {hasShine ? (
          <rect
            x={x - w}
            y={y}
            width={w * 3}
            height={h}
            fill={`url(#${id("shine")})`}
            className={pointerX === null ? "shine-auto" : undefined}
            style={
              pointerX === null
                ? undefined
                : { transform: `translateX(${(pointerX - 0.5) * w * 1.6}px)` }
            }
          />
        ) : null}
      </g>

      {laminated ? (
        <path d={labelPath} fill="none" stroke="#fff" strokeOpacity={0.6} strokeWidth={Math.max(w, h) * 0.004} />
      ) : null}

      {showGuides && config.shape !== "file-contour" ? (
        <path
          d={cutPath}
          fill="none"
          stroke="#e0245e"
          strokeWidth={Math.max(w, h) * 0.003}
          strokeDasharray={`${Math.max(w, h) * 0.02} ${Math.max(w, h) * 0.012}`}
          data-testid="cut-line"
        />
      ) : null}

      {showGuides && config.shape === "file-contour" ? (
        <text x={x + w / 2} y={y - fontSize * 0.6} fontSize={fontSize} textAnchor="middle" fill="#e0245e">
          Corte según tu archivo
        </text>
      ) : null}

      {showGuides ? (
        <g fill="currentColor" stroke="currentColor" className="text-muted-foreground" fontSize={fontSize}>
          <line x1={x} x2={x + w} y1={y + h + margin * 0.45} y2={y + h + margin * 0.45} strokeWidth={fontSize * 0.06} />
          <text x={x + w / 2} y={y + h + margin * 0.45 + fontSize * 1.2} textAnchor="middle" stroke="none">
            {formatLength(config.widthIn, config.unit)}
          </text>
          <line x1={x + w + margin * 0.45} x2={x + w + margin * 0.45} y1={y} y2={y + h} strokeWidth={fontSize * 0.06} />
          <text
            x={x + w + margin * 0.45 + fontSize * 1.2}
            y={y + h / 2}
            textAnchor="middle"
            stroke="none"
            transform={`rotate(90 ${x + w + margin * 0.45 + fontSize * 1.2} ${y + h / 2})`}
          >
            {formatLength(config.heightIn, config.unit)}
          </text>
        </g>
      ) : null}
    </svg>
  );
}

interface DesignLayerProps {
  asset: DesignAsset | null;
  x: number;
  y: number;
  w: number;
  h: number;
  sampleFill: string;
}

function DesignLayer({ asset, x, y, w, h, sampleFill }: DesignLayerProps) {
  const s = Math.min(w, h);
  if (!asset) {
    return (
      <g>
        <rect x={x} y={y} width={w} height={h} fill={sampleFill} />
        <text x={x + w / 2} y={y + h / 2} fontSize={s * 0.2} fontWeight={800} fill="#fff" textAnchor="middle">
          TU MARCA
        </text>
        <text x={x + w / 2} y={y + h / 2 + s * 0.16} fontSize={s * 0.08} fill="#fff" textAnchor="middle">
          Etiqueta de ejemplo
        </text>
      </g>
    );
  }
  if (asset.kind === "placeholder") {
    const name = asset.fileName.length > 28 ? `${asset.fileName.slice(0, 25)}…` : asset.fileName;
    return (
      <g>
        <rect x={x} y={y} width={w} height={h} fill="#e7e5e0" />
        <text x={x + w / 2} y={y + h / 2 - s * 0.04} fontSize={s * 0.09} fontWeight={600} fill="#444" textAnchor="middle">
          {name}
        </text>
        <text x={x + w / 2} y={y + h / 2 + s * 0.1} fontSize={s * 0.065} fill="#666" textAnchor="middle">
          {PLACEHOLDER_SHORT[asset.reason]}
        </text>
      </g>
    );
  }
  return <image href={asset.src} x={x} y={y} width={w} height={h} preserveAspectRatio="xMidYMid slice" />;
}
```

- [ ] **Step 5: Create `src/components/configurator/preview-panel.tsx`**

```tsx
"use client";

import { Button } from "@/components/ui/button";
import { BACKDROPS } from "@/lib/configurator/options";
import type { ConfiguratorAction, ConfiguratorState } from "@/lib/configurator/state";
import { cn } from "@/lib/utils";
import { PreviewStage } from "./preview-stage";

interface PreviewPanelProps {
  state: ConfiguratorState;
  dispatch: React.Dispatch<ConfiguratorAction>;
  className?: string;
}

export function PreviewPanel({ state, dispatch, className }: PreviewPanelProps) {
  const { config } = state;

  return (
    <div className={cn("bg-muted/30 relative overflow-hidden rounded-xl border", className)}>
      <PreviewStage config={config} asset={state.asset} showGuides={state.showGuides} />
      <div className="absolute top-3 right-3 flex gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-pressed={state.showGuides}
          onClick={() => dispatch({ type: "toggleGuides" })}
        >
          Guías
        </Button>
      </div>
      {config.material === "bopp-clear" ? (
        <div className="bg-background/90 absolute bottom-3 left-3 flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs">
          <span>Fondo:</span>
          {BACKDROPS.map((b) => (
            <button
              key={b.id}
              type="button"
              aria-label={`Fondo ${b.label}`}
              aria-pressed={config.backdrop === b.id}
              onClick={() => dispatch({ type: "setBackdrop", backdrop: b.id })}
              className={cn(
                "size-5 rounded-full border-2",
                config.backdrop === b.id ? "border-foreground" : "border-transparent",
              )}
              style={{ backgroundColor: b.color }}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
```

- [ ] **Step 6: Put the preview in the layout**

In `src/components/configurator/configurator.tsx`, add:

```tsx
import { PreviewPanel } from "./preview-panel";
```

and replace the placeholder `<div className="bg-muted/30 h-[45vh] … />` with:

```tsx
<PreviewPanel
  state={state}
  dispatch={dispatch}
  className="h-[45vh] lg:sticky lg:top-8 lg:h-[calc(100vh-4rem)]"
/>
```

- [ ] **Step 7: Verify in the browser**

Run: `pnpm dev`, open `/configurador`. Check each of these:
- With no file: the sample "TU MARCA" design appears on a checkerboard, with the cut line and rulers.
- Each material looks distinct: matte grain, gloss shine sweep, white BOPP, transparent BOPP over the backdrop with backdrop swatches, metallic silver.
- Laminada adds the sheen and the white edge.
- Moving the mouse over a gloss label moves the shine.
- Shape and size changes animate smoothly. "Corte según mi archivo" hides the dashed line and shows the note.
- "Guías" toggles the cut line and rulers. Centímetros updates the rulers.
- A PDF upload shows its real artwork. A `.cdr` upload shows the placeholder.
- Dark mode still looks right.

- [ ] **Step 8: Verify**

Run: `pnpm format && pnpm lint && npx tsc --noEmit && pnpm test && pnpm build`
Expected: all pass.

---

### Task 9: Price summary and demo checkout

**Files:**
- Create: `src/components/configurator/price-summary.tsx`
- Modify: `src/components/configurator/configurator.tsx`

**Interfaces:**
- Consumes: `PriceBreakdown`, `IS_PLACEHOLDER_PRICING`, `IVA_RATE`, catalog + `findChoice`, `formatLength`, `DesignAsset`, shadcn `Dialog*`, `Badge`.
- Produces: `PriceSummary(props: { config: LabelConfig; asset: DesignAsset | null; price: PriceBreakdown; className?: string })`. The total element has `data-testid="price-total"`.

- [ ] **Step 1: Create `src/components/configurator/price-summary.tsx`**

```tsx
"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FINISHES, MATERIALS, SHAPES, findChoice } from "@/lib/configurator/options";
import { IS_PLACEHOLDER_PRICING, IVA_RATE, type PriceBreakdown } from "@/lib/configurator/pricing";
import type { LabelConfig } from "@/lib/configurator/types";
import { formatLength } from "@/lib/configurator/units";
import type { DesignAsset } from "@/lib/design-file/types";
import { cn } from "@/lib/utils";

const mxn = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

interface PriceSummaryProps {
  config: LabelConfig;
  asset: DesignAsset | null;
  price: PriceBreakdown;
  className?: string;
}

export function PriceSummary({ config, asset, price, className }: PriceSummaryProps) {
  const [open, setOpen] = useState(false);

  const rows: [string, string][] = [
    ["Archivo", asset?.fileName ?? "Diseño de ejemplo"],
    ["Material", findChoice(MATERIALS, config.material).label],
    ["Acabado", findChoice(FINISHES, config.finish).label],
    ["Forma", findChoice(SHAPES, config.shape).label],
    ["Tamaño", `${formatLength(config.widthIn, config.unit)} × ${formatLength(config.heightIn, config.unit)}`],
    ["Cantidad", config.quantity.toLocaleString("es-MX")],
  ];
  const breakdown: [string, number][] = [
    ["Subtotal", price.subtotal],
    ["Preparación", price.setupFee],
    [`IVA (${Math.round(IVA_RATE * 100)}%)`, price.iva],
  ];

  return (
    <div className={cn("bg-background/95 rounded-xl border p-4 shadow-lg backdrop-blur", className)}>
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-1">
          {IS_PLACEHOLDER_PRICING ? <Badge variant="outline">Precios de demostración</Badge> : null}
          <p className="text-2xl font-semibold tabular-nums" data-testid="price-total">
            {mxn.format(price.total)}
          </p>
          <p className="text-muted-foreground text-xs">
            {mxn.format(price.unitPrice)} por etiqueta · IVA incluido
          </p>
        </div>
        <Button size="lg" onClick={() => setOpen(true)}>
          Pagar
        </Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Resumen de tu pedido</DialogTitle>
            <DialogDescription>
              Pedido de demostración — todavía no se realiza ningún cobro.
            </DialogDescription>
          </DialogHeader>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            {rows.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="truncate text-right">{value}</dd>
              </div>
            ))}
          </dl>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t pt-3 text-sm">
            {breakdown.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="text-right tabular-nums">{mxn.format(value)}</dd>
              </div>
            ))}
            <dt className="font-semibold">Total</dt>
            <dd className="text-right font-semibold tabular-nums">{mxn.format(price.total)}</dd>
          </dl>
          <DialogFooter>
            <Button onClick={() => setOpen(false)}>Entendido</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
```

- [ ] **Step 2: Add it to the layout**

In `src/components/configurator/configurator.tsx`:

```tsx
import { PriceSummary } from "./price-summary";
```

change `const { state, dispatch, uploadFile } = useConfigurator();` to:

```tsx
const { state, dispatch, uploadFile, price } = useConfigurator();
```

and after `<OptionsPanel … />` add:

```tsx
<PriceSummary
  className="sticky bottom-0 z-10 lg:bottom-4"
  config={state.config}
  asset={state.asset}
  price={price}
/>
```

- [ ] **Step 3: Verify in the browser**

Run: `pnpm dev`, open `/configurador`. Set 3×2 in, Couché satín mate, Laminada, 500.
Expected: the total reads **$612.48** and the line under it reads $1.22 por etiqueta. Every option change updates the total instantly. "Pagar" opens the summary with the demo notice and the breakdown (Subtotal $378.00, Preparación $150.00, IVA $84.48). On a phone-width window, the price bar stays stuck to the bottom of the screen.

- [ ] **Step 4: Verify**

Run: `pnpm format && pnpm lint && npx tsc --noEmit && pnpm test && pnpm build`
Expected: all pass.

---

### Task 10: 3D view

**Files:**
- Create: `src/lib/configurator/label-surface.ts`, `src/components/configurator/webgl.ts`, `src/components/configurator/label-texture.ts`, `src/components/configurator/preview-3d.tsx`
- Test: `src/lib/configurator/label-surface.test.ts`
- Modify: `src/components/configurator/preview-panel.tsx`, `package.json`

**Interfaces:**
- Consumes: `LabelConfig`, `MaterialId`, `shapePath`, `DesignAsset`, `ChoiceGroup`, `Dialog*`.
- Produces:
  - `labelSurface(config: Pick<LabelConfig, "material" | "finish">): { roughness: number; metalness: number; clearcoat: number; clearcoatRoughness: number; transparent: boolean; alphaTest: number }`
  - `isWebGLAvailable(): boolean`
  - `renderLabelTexture(config: LabelConfig, asset: DesignAsset | null): Promise<HTMLCanvasElement>`
  - `default export Preview3D(props: { config: LabelConfig; asset: DesignAsset | null })`

- [ ] **Step 1: Write the failing test** `src/lib/configurator/label-surface.test.ts`

```ts
import { describe, expect, it } from "vitest";
import { labelSurface } from "./label-surface";

describe("labelSurface", () => {
  it("makes matte rougher than gloss", () => {
    const matte = labelSurface({ material: "coated-matte", finish: "unlaminated" });
    const gloss = labelSurface({ material: "coated-gloss", finish: "unlaminated" });
    expect(matte.roughness).toBeGreaterThan(gloss.roughness);
  });

  it("adds a clearcoat and smooths the surface when laminated", () => {
    const s = labelSurface({ material: "coated-matte", finish: "laminated" });
    expect(s.clearcoat).toBe(1);
    expect(s.roughness).toBeLessThanOrEqual(0.3);
  });

  it("makes metallic BOPP metallic", () => {
    expect(labelSurface({ material: "bopp-metallic", finish: "unlaminated" }).metalness).toBe(0.85);
  });

  it("makes clear BOPP transparent", () => {
    expect(labelSurface({ material: "bopp-clear", finish: "unlaminated" })).toMatchObject({
      transparent: true,
      alphaTest: 0,
    });
  });
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `pnpm test`
Expected: FAIL, cannot resolve `./label-surface`.

- [ ] **Step 3: Create `src/lib/configurator/label-surface.ts`**

```ts
import type { LabelConfig, MaterialId } from "./types";

const ROUGHNESS: Record<MaterialId, number> = {
  "coated-matte": 0.9,
  "coated-gloss": 0.35,
  "bopp-white": 0.4,
  "bopp-clear": 0.2,
  "bopp-metallic": 0.3,
};

export interface LabelSurface {
  roughness: number;
  metalness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  transparent: boolean;
  alphaTest: number;
}

export function labelSurface(config: Pick<LabelConfig, "material" | "finish">): LabelSurface {
  const laminated = config.finish === "laminated";
  const clear = config.material === "bopp-clear";
  const roughness = ROUGHNESS[config.material];
  return {
    roughness: laminated ? Math.min(roughness, 0.3) : roughness,
    metalness: config.material === "bopp-metallic" ? 0.85 : 0,
    clearcoat: laminated || config.material === "coated-gloss" ? 1 : 0,
    clearcoatRoughness: 0.1,
    transparent: clear,
    alphaTest: clear ? 0 : 0.5,
  };
}
```

- [ ] **Step 4: Run tests and confirm they pass**

Run: `pnpm test`
Expected: PASS.

- [ ] **Step 5: Install three.js**

```bash
pnpm add three @react-three/fiber @react-three/drei
pnpm add -D @types/three
pnpm peers check
```

Expected: no unmet peers for `react`, `react-dom` or `three`. If fiber reports an unmet React peer, stop and report it rather than changing React.

- [ ] **Step 6: Create `src/components/configurator/webgl.ts`**

```ts
let cached: boolean | undefined;

export function isWebGLAvailable(): boolean {
  if (cached !== undefined) return cached;
  try {
    const canvas = document.createElement("canvas");
    cached = Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    cached = false;
  }
  return cached;
}
```

- [ ] **Step 7: Create `src/components/configurator/label-texture.ts`**

```ts
import { shapePath } from "@/lib/configurator/shape-path";
import type { LabelConfig, MaterialId } from "@/lib/configurator/types";
import type { DesignAsset } from "@/lib/design-file/types";

const PX_PER_IN = 200;

const BASE_COLORS: Record<MaterialId, string | null> = {
  "coated-matte": "#fbfaf6",
  "coated-gloss": "#fbfaf6",
  "bopp-white": "#ffffff",
  "bopp-clear": null,
  "bopp-metallic": "#c9cdd1",
};

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Texture image failed to load"));
    img.src = src;
  });
}

export async function renderLabelTexture(
  config: LabelConfig,
  asset: DesignAsset | null,
): Promise<HTMLCanvasElement> {
  const { widthIn: w, heightIn: h } = config;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * PX_PER_IN);
  canvas.height = Math.round(h * PX_PER_IN);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");

  ctx.scale(PX_PER_IN, PX_PER_IN);
  ctx.clip(new Path2D(shapePath(config.shape, w, h)));

  const base = BASE_COLORS[config.material];
  if (base) {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
  }

  if (asset?.kind === "image") {
    const img = await loadHtmlImage(asset.src);
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    if (config.material === "bopp-metallic") ctx.globalCompositeOperation = "multiply";
    ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
    ctx.globalCompositeOperation = "source-over";
  } else if (!asset) {
    const gradient = ctx.createLinearGradient(0, 0, w, h);
    gradient.addColorStop(0, "#ff7a45");
    gradient.addColorStop(1, "#ffc24b");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 ${Math.min(w, h) * 0.2}px system-ui, sans-serif`;
    ctx.fillText("TU MARCA", w / 2, h / 2);
  } else {
    ctx.fillStyle = "#e7e5e0";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#444";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `600 ${Math.min(w, h) * 0.09}px system-ui, sans-serif`;
    ctx.fillText(asset.fileName, w / 2, h / 2, w * 0.9);
  }

  return canvas;
}
```

- [ ] **Step 8: Create `src/components/configurator/preview-3d.tsx`**

Scene units are inches. Each scene is scaled to fit the camera.

```tsx
"use client";

import { Environment, Lightformer, OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { useEffect, useState } from "react";
import * as THREE from "three";
import { labelSurface } from "@/lib/configurator/label-surface";
import type { BackdropId, LabelConfig } from "@/lib/configurator/types";
import type { DesignAsset } from "@/lib/design-file/types";
import { ChoiceGroup } from "./choice-group";
import { renderLabelTexture } from "./label-texture";

type SceneId = "bottle" | "roll";

const BOTTLE_LOOKS: Record<BackdropId, { color: string; transmission: number }> = {
  glass: { color: "#dfeef0", transmission: 0.9 },
  amber: { color: "#8a4b1f", transmission: 0.6 },
  dark: { color: "#23272b", transmission: 0 },
};

interface SceneProps {
  config: LabelConfig;
  texture: THREE.Texture;
}

function LabelMaterial({ config, texture }: SceneProps) {
  return <meshPhysicalMaterial map={texture} side={THREE.DoubleSide} {...labelSurface(config)} />;
}

function BottleScene({ config, texture }: SceneProps) {
  const r = Math.max(1, config.widthIn / (2 * Math.PI * 0.7));
  const height = Math.max(config.heightIn * 2, 4);
  const theta = config.widthIn / (r * 1.01);
  const scale = 5 / Math.max(height + 1.2, r * 2);
  const bottle = BOTTLE_LOOKS[config.material === "bopp-clear" ? config.backdrop : "amber"];

  return (
    <group scale={scale} position={[0, -0.4, 0]}>
      <mesh>
        <cylinderGeometry args={[r, r, height, 64]} />
        <meshPhysicalMaterial color={bottle.color} roughness={0.15} transmission={bottle.transmission} thickness={0.5} />
      </mesh>
      <mesh position={[0, height / 2 + 0.6, 0]}>
        <cylinderGeometry args={[r * 0.35, r * 0.6, 1.2, 48]} />
        <meshPhysicalMaterial color={bottle.color} roughness={0.15} transmission={bottle.transmission} thickness={0.5} />
      </mesh>
      <mesh>
        <cylinderGeometry args={[r * 1.01, r * 1.01, config.heightIn, 96, 1, true, -theta / 2, theta]} />
        <LabelMaterial config={config} texture={texture} />
      </mesh>
    </group>
  );
}

function RollScene({ config, texture }: SceneProps) {
  const gap = 0.125;
  const rollR = 2.2;
  const coreR = 1.5;
  const rollWidth = config.widthIn + 0.25;
  const stripLength = 3 * (config.heightIn + gap);
  const scale = 6 / Math.max(rollWidth, rollR * 2 + stripLength);

  return (
    <group scale={scale} rotation={[0.5, -0.4, 0]}>
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[rollR, rollR, rollWidth, 64]} />
        <meshStandardMaterial color="#f4f1e8" roughness={0.8} />
      </mesh>
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[coreR, coreR, rollWidth + 0.02, 48]} />
        <meshStandardMaterial color="#a07a4f" roughness={0.9} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -rollR, stripLength / 2]}>
        <planeGeometry args={[rollWidth, stripLength]} />
        <meshStandardMaterial color="#f4f1e8" roughness={0.8} side={THREE.DoubleSide} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, -rollR + 0.01, gap / 2 + config.heightIn / 2 + i * (config.heightIn + gap)]}
        >
          <planeGeometry args={[config.widthIn, config.heightIn]} />
          <LabelMaterial config={config} texture={texture} />
        </mesh>
      ))}
    </group>
  );
}

interface Preview3DProps {
  config: LabelConfig;
  asset: DesignAsset | null;
}

export default function Preview3D({ config, asset }: Preview3DProps) {
  const [scene, setScene] = useState<SceneId>("bottle");
  const [texture, setTexture] = useState<THREE.CanvasTexture | null>(null);

  useEffect(() => {
    let cancelled = false;
    let created: THREE.CanvasTexture | null = null;
    renderLabelTexture(config, asset).then((canvas) => {
      if (cancelled) return;
      created = new THREE.CanvasTexture(canvas);
      created.colorSpace = THREE.SRGBColorSpace;
      created.anisotropy = 8;
      setTexture(created);
    });
    return () => {
      cancelled = true;
      created?.dispose();
    };
  }, [config, asset]);

  return (
    <div className="space-y-3">
      <ChoiceGroup
        title="Ver como"
        options={[
          { id: "bottle" as const, label: "Botella" },
          { id: "roll" as const, label: "Rollo" },
        ]}
        value={scene}
        onChange={setScene}
      />
      <div className="bg-muted h-[420px] w-full overflow-hidden rounded-lg">
        <Canvas camera={{ position: [0, 1.5, 9], fov: 35 }} dpr={[1, 2]}>
          <ambientLight intensity={0.4} />
          <directionalLight position={[5, 5, 5]} intensity={1.2} />
          <Environment resolution={256}>
            <Lightformer intensity={2} position={[0, 5, -5]} scale={[10, 5, 1]} />
            <Lightformer intensity={1} position={[-5, 1, 1]} rotation-y={Math.PI / 2} scale={[10, 2, 1]} />
            <Lightformer intensity={1} position={[5, 1, 1]} rotation-y={-Math.PI / 2} scale={[10, 2, 1]} />
          </Environment>
          {texture ? (
            scene === "bottle" ? (
              <BottleScene config={config} texture={texture} />
            ) : (
              <RollScene config={config} texture={texture} />
            )
          ) : null}
          <OrbitControls
            enablePan={false}
            autoRotate={scene === "bottle"}
            autoRotateSpeed={1.5}
            minDistance={4}
            maxDistance={16}
          />
        </Canvas>
      </div>
    </div>
  );
}
```

`Environment` with `Lightformer` children builds its lighting locally, so no HDR file is fetched from a CDN.

- [ ] **Step 9: Add the "Ver en 3D" button and dialog** in `src/components/configurator/preview-panel.tsx`

Add imports:

```tsx
import dynamic from "next/dynamic";
import { useState, useSyncExternalStore } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { isWebGLAvailable } from "./webgl";
```

Above the component:

```tsx
const Preview3D = dynamic(() => import("./preview-3d"), {
  ssr: false,
  loading: () => <p className="text-muted-foreground p-8 text-center text-sm">Cargando vista 3D…</p>,
});

const noopSubscribe = () => () => {};
```

Inside `PreviewPanel`, after `const { config } = state;`:

```tsx
const [open3d, setOpen3d] = useState(false);
const webgl = useSyncExternalStore(noopSubscribe, isWebGLAvailable, () => false);
```

In the top-right button group, after the "Guías" button:

```tsx
{webgl ? (
  <Button type="button" size="sm" variant="outline" onClick={() => setOpen3d(true)}>
    Ver en 3D
  </Button>
) : null}
```

And as the last child of the outer `<div>`:

```tsx
<Dialog open={open3d} onOpenChange={setOpen3d}>
  <DialogContent className="sm:max-w-3xl">
    <DialogHeader>
      <DialogTitle>Vista 3D</DialogTitle>
      <DialogDescription>Arrastra para girar. Usa la rueda o pellizca para acercar.</DialogDescription>
    </DialogHeader>
    {open3d ? <Preview3D config={config} asset={state.asset} /> : null}
  </DialogContent>
</Dialog>
```

- [ ] **Step 10: Verify in the browser**

Run: `pnpm dev`, open `/configurador`, click "Ver en 3D".
Expected: the network tab shows the three.js chunk loading only on this click. The bottle rotates with the label wrapped around the front. Matte looks flat, gloss and laminated show reflections, metallic reflects like metal, and transparent BOPP shows the bottle through the label. Switching to "Rollo" shows the roll with three labels on the strip. Closing and reopening the dialog after changing material shows the new material. Run `pnpm build` and confirm that the `/configurador` first-load JS in the route table did not grow by the size of three.js.

- [ ] **Step 11: Verify**

Run: `pnpm format && pnpm lint && npx tsc --noEmit && pnpm test && pnpm build`
Expected: all pass.

---

### Task 11: End-to-end test and CI

**Files:**
- Create: `playwright.config.ts`, `e2e/configurator.spec.ts`, `e2e/fixtures/make-pdf.ts`
- Modify: `package.json` (script `test:e2e`), `.gitignore`, `.github/workflows/ci.yml`. (`vitest.config.ts` already only includes `src/**/*.test.ts`, so Vitest ignores `e2e/`.)

**Interfaces:**
- Consumes: the UI from Tasks 6–9: label "Ancho (in)", `data-testid="file-input"`, `data-testid="price-total"`, buttons named by option label, "Pagar".
- Produces: `makePdf(widthPt: number, heightPt: number): Buffer`.

- [ ] **Step 1: Install Playwright**

```bash
pnpm add -D @playwright/test
pnpm exec playwright install chromium
```

Add to `package.json` `scripts`:

```json
"test:e2e": "playwright test"
```

Append to `.gitignore`:

```
# playwright
/test-results/
/playwright-report/
```

- [ ] **Step 2: Create `playwright.config.ts`**

```ts
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  use: { baseURL: "http://localhost:3000" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: process.env.CI ? "pnpm start" : "pnpm dev",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
```

- [ ] **Step 3: Create `e2e/fixtures/make-pdf.ts`**

Builds a valid one-page PDF with a filled rectangle, with correct xref offsets, so no binary fixture is committed.

```ts
export function makePdf(widthPt: number, heightPt: number): Buffer {
  const content = `1 0.4 0.2 rg 0 0 ${widthPt} ${heightPt} re f`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${widthPt} ${heightPt}] /Contents 4 0 R >>`,
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, "latin1");
}
```

- [ ] **Step 4: Write the test** `e2e/configurator.spec.ts`

```ts
import { expect, test } from "@playwright/test";
import { makePdf } from "./fixtures/make-pdf";

test("configure a label from upload to demo checkout", async ({ page }) => {
  await page.goto("/configurador");
  await expect(page.getByTestId("preview-stage")).toBeVisible();

  // 4 × 6 in page (72 pt per inch).
  await page.getByTestId("file-input").setInputFiles({
    name: "diseno.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(288, 432),
  });
  await expect(page.getByText("diseno.pdf")).toBeVisible();
  await expect(page.getByLabel("Ancho (in)")).toHaveValue("4");
  await expect(page.getByLabel("Alto (in)")).toHaveValue("6");

  const total = page.getByTestId("price-total");
  let previous = await total.textContent();
  for (const option of ["BOPP metalizado", "Laminada", "Círculo", "1,000"]) {
    await page.getByRole("button", { name: option, exact: true }).click();
    await expect(total).not.toHaveText(previous ?? "");
    previous = await total.textContent();
  }

  await page.getByRole("button", { name: "Pagar" }).click();
  await expect(page.getByText("Pedido de demostración")).toBeVisible();
});
```

- [ ] **Step 5: Run it**

Run: `pnpm test:e2e`
Expected: 1 passed. If it fails on the size fields, check the browser console in `pnpm dev` for the pdf.js worker (see Task 7 Step 4).

- [ ] **Step 6: Add tests to CI** in `.github/workflows/ci.yml`

After the "Check formatting" step add:

```yaml
      - name: Unit tests
        run: pnpm test
```

After the "Build" step add:

```yaml
      - name: Install Playwright browser
        run: pnpm exec playwright install --with-deps chromium

      - name: End-to-end tests
        run: pnpm test:e2e
```

- [ ] **Step 7: Verify**

Run: `pnpm format && pnpm lint && npx tsc --noEmit && pnpm test && pnpm build && pnpm test:e2e`
Expected: all pass.

---

### Task 12: Docs and hand-off

**Files:**
- Modify: `CLAUDE.md` (commands), `README.md` (scripts)

- [ ] **Step 1: Document the new commands**

In `CLAUDE.md`, in the `## Commands` code block, add:

```bash
pnpm test          # vitest unit tests (src/**/*.test.ts)
pnpm test:e2e      # playwright end-to-end tests (e2e/)
```

and change the "Before considering a change done" sentence to:

```
Before considering a change done, run `pnpm test`, `pnpm lint`, `pnpm format:check`, `npx tsc --noEmit`, and `pnpm build` (plus `pnpm test:e2e` when UI flows change) — this mirrors what CI (`.github/workflows/ci.yml`) checks on every push/PR to `main`.
```

In `README.md` under `## Scripts`, add:

```
- `pnpm test` — unit tests (Vitest)
- `pnpm test:e2e` — end-to-end tests (Playwright)
```

- [ ] **Step 2: Full verification**

Run: `pnpm format && pnpm lint && pnpm format:check && npx tsc --noEmit && pnpm test && pnpm build && pnpm test:e2e`
Expected: all pass.

- [ ] **Step 3: Hand off per `shipping-changes`**

Commit the doc changes on `feat/label-configurator` (do not push). Tell the user the configurator is ready to try with `pnpm dev` at `/configurador`, and list what to check (Task 8 Step 7, Task 9 Step 3, Task 10 Step 10). Then follow `.claude/skills/shipping-changes/SKILL.md`: wait for their approval, run `/code-review`, apply approved findings, and ask before merging or pushing.
