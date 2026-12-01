# Artwork Margin and Sheet-Based Quantity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an artwork margin that insets the design inside the chosen label, using an evenly inset copy of each shape. Make the quantity control sheet-aware: its quick-pick chips are 40/50/100/200 planillas, and the input snaps up to the 40-sheet minimum.

**Architecture:**
- Pure helpers carry the logic:
  - `src/lib/configurator/margin.ts`: allowed presets, fitting, and the art box and art path.
  - `src/lib/configurator/quantity.ts`: the minimum, the presets and the effective count.
  - `label-count.ts`: parsing with a reason.
- `LabelConfig` gains `marginIn`, and the reducer re-fits it whenever the size changes.
- The 2D stage, the sheet preview and the 3D texture each clip the artwork to `artPath()` and place it in `artBox()`.

**Tech Stack:** Next.js 16, React 19.3, TypeScript 6, Tailwind 4, shadcn/ui (base-nova on `@base-ui/react`), Vitest 5, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-30-margin-and-quantity-design.md`

## Global Constraints

- Package manager: **pnpm** only. No new dependencies.
- Customer-facing copy is in **Spanish (es-MX)**. Code is in English. Sizes are stored in **inches**.
- The margin presets are exactly `[0, 1/16, 1/8, 1/4]` in. The artwork must keep at least **0.25 in** on its short side. The margin never changes size, layout or price.
- The quantity presets are exactly **40, 50, 100 and 200 planillas** × labels per sheet. The minimum is `MIN_SHEETS × perSheet`.
- Never hand-write `src/components/ui/*`.
- **Commits:**
  - Commit on the local branch `feat/label-configurator` only. Never push, never touch `main`.
  - Make one commit per task, with the message given and ending in the line `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
  - Stage files by explicit path. Never stage `AGENTS.md`.
- **Verification:** `pnpm format`, `pnpm lint`, `pnpm format:check`, `npx tsc --noEmit`, `pnpm test`, `pnpm build`. Also run `pnpm test:e2e` where the task says so.
- **Dev server:** a dev server may already be running on port 3000, and it may be the user's. Reuse it and never stop it. Stop any server you start yourself by its PID. Never run `pkill -f "next dev"`. Never print `BANXICO_TOKEN`.

---

### Task 1: Margin model

**Files:**
- Modify: `src/lib/configurator/types.ts`, `src/lib/configurator/options.ts`, `src/lib/configurator/shape-path.ts`, `src/lib/configurator/state.ts`
- Create: `src/lib/configurator/margin.ts`
- Test: `src/lib/configurator/margin.test.ts`, `src/lib/configurator/shape-path.test.ts`, `src/lib/configurator/state.test.ts`

**Interfaces:**
- Produces:
  - `LabelConfig.marginIn: number`
  - `MARGIN_PRESETS_IN`, `MIN_ART_IN`
  - `shapePath(shape, w, h, x?, y?, radius?)`
  - `maxMarginIn(w, h)`, `allowedMargins(w, h): number[]`, `fitMargin(m, w, h): number`
  - `artBox(w, h, m, x?, y?): { x, y, w, h }`, `artPath(shape, w, h, m, x?, y?): string`
  - Reducer action `{ type: "setMargin"; marginIn: number }`

- [ ] **Step 1: Write the failing test** `src/lib/configurator/margin.test.ts`

```ts
import { describe, expect, it } from "vitest";
import { allowedMargins, artBox, artPath, fitMargin } from "./margin";

describe("margin", () => {
  it("allows every preset on a normal label", () => {
    expect(allowedMargins(3, 2)).toEqual([0, 1 / 16, 1 / 8, 1 / 4]);
  });

  it("drops presets that leave less than 1/4 in of artwork", () => {
    expect(allowedMargins(0.5, 0.5)).toEqual([0, 1 / 16, 1 / 8]);
  });

  it("fits a margin to the largest allowed preset", () => {
    expect(fitMargin(0.25, 0.6, 3)).toBe(0.125);
    expect(fitMargin(0.25, 3, 2)).toBe(0.25);
    expect(fitMargin(0, 0.5, 0.5)).toBe(0);
  });

  it("shrinks the artwork box by the margin on every side", () => {
    expect(artBox(3, 2, 0.125, 1, 1)).toEqual({
      x: 1.125,
      y: 1.125,
      w: 2.75,
      h: 1.75,
    });
  });

  it("insets rectangles evenly", () => {
    expect(artPath("rectangle", 3, 2, 0.125)).toBe(
      "M0.125 0.125H2.875V1.875H0.125Z",
    );
  });

  it("keeps rounded corners concentric", () => {
    expect(artPath("rounded", 3, 2, 1 / 16)).toContain("A0.0625 0.0625");
    expect(artPath("rounded", 3, 2, 1 / 4)).toContain("A0 0");
  });

  it("insets circles and ovals", () => {
    expect(artPath("oval", 4, 2, 0.25)).toContain("A1.75 0.75");
    expect(artPath("circle", 2, 2, 0.25)).toContain("A0.75 0.75");
  });
});
```

In `src/lib/configurator/shape-path.test.ts`, add this test:

```ts
  it("accepts a custom corner radius for rounded labels", () => {
    expect(shapePath("rounded", 3, 2, 0, 0, 0.05)).toContain("A0.05 0.05");
  });
```

In `src/lib/configurator/state.test.ts`, add these tests inside the `describe`:

```ts
  it("sets a margin preset", () => {
    const s = configuratorReducer(initialState, {
      type: "setMargin",
      marginIn: 0.125,
    });
    expect(s.config.marginIn).toBe(0.125);
  });

  it("lowers the margin when the label becomes too small for it", () => {
    const wide = configuratorReducer(initialState, {
      type: "setMargin",
      marginIn: 0.25,
    });
    const s = configuratorReducer(wide, {
      type: "setSize",
      widthIn: 0.6,
      heightIn: 3,
    });
    expect(s.config.marginIn).toBe(0.125);
  });
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `pnpm test`
Expected: FAIL. `./margin` cannot be resolved, `setMargin` is unknown, and the rounded label with radius 0.05 still uses 0.125.

- [ ] **Step 3: Implement**

`src/lib/configurator/types.ts`: add this field to `LabelConfig`, after `heightIn`:

```ts
  /** Unprinted border inside the label; the artwork shrinks by this on every side. */
  marginIn: number;
```

`src/lib/configurator/options.ts`:
- Fix the comment stacking. The comment `/** A label must fit the tabloid's printable area in some orientation. */` must sit directly above `SIZE_LIMITS_IN`, not above `MAX_LABELS`.
- Add `marginIn: 0,` to `DEFAULT_CONFIG` after `heightIn: 2,`.
- Add, after `ROUNDED_CORNER_RADIUS_IN`:

```ts
/** Unprinted border presets between the artwork and the label edge, inches. */
export const MARGIN_PRESETS_IN: readonly number[] = [0, 1 / 16, 1 / 8, 1 / 4];

/** A margin must leave at least this much artwork on the label's short side. */
export const MIN_ART_IN = 0.25;
```

`src/lib/configurator/shape-path.ts`:
- Add a sixth parameter, `radius: number = ROUNDED_CORNER_RADIUS_IN`.
- In the `"rounded"` case, use `const r = Math.min(radius, w / 2, h / 2);`.

Create `src/lib/configurator/margin.ts`:

```ts
import {
  MARGIN_PRESETS_IN,
  MIN_ART_IN,
  ROUNDED_CORNER_RADIUS_IN,
} from "./options";
import { shapePath } from "./shape-path";
import type { ShapeId } from "./types";

const EPS = 1e-9;

/** Largest margin that still leaves MIN_ART_IN of artwork on the short side. */
export function maxMarginIn(widthIn: number, heightIn: number): number {
  return Math.max(0, (Math.min(widthIn, heightIn) - MIN_ART_IN) / 2);
}

export function allowedMargins(widthIn: number, heightIn: number): number[] {
  const max = maxMarginIn(widthIn, heightIn) + EPS;
  return MARGIN_PRESETS_IN.filter((m) => m <= max);
}

/** The largest allowed preset not above `marginIn` (0 is always allowed). */
export function fitMargin(
  marginIn: number,
  widthIn: number,
  heightIn: number,
): number {
  const fitting = allowedMargins(widthIn, heightIn).filter(
    (m) => m <= marginIn + EPS,
  );
  return fitting.length > 0 ? fitting[fitting.length - 1] : 0;
}

export interface ArtBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where the artwork goes: the label's box shrunk by the margin on every side. */
export function artBox(
  widthIn: number,
  heightIn: number,
  marginIn: number,
  x = 0,
  y = 0,
): ArtBox {
  return {
    x: x + marginIn,
    y: y + marginIn,
    w: widthIn - 2 * marginIn,
    h: heightIn - 2 * marginIn,
  };
}

/** The artwork's clip: the label's shape inset evenly by the margin. */
export function artPath(
  shape: ShapeId,
  widthIn: number,
  heightIn: number,
  marginIn: number,
  x = 0,
  y = 0,
): string {
  const box = artBox(widthIn, heightIn, marginIn, x, y);
  return shapePath(
    shape,
    box.w,
    box.h,
    box.x,
    box.y,
    Math.max(0, ROUNDED_CORNER_RADIUS_IN - marginIn),
  );
}
```

`src/lib/configurator/state.ts`:
- Import `fitMargin` from `./margin`.
- Add `| { type: "setMargin"; marginIn: number }` to `ConfiguratorAction`.
- Make `withSize` re-fit the margin. Replace its two `return` lines with:

```ts
  const final =
    config.shape === "circle"
      ? {
          widthIn: Math.min(size.widthIn, size.heightIn),
          heightIn: Math.min(size.widthIn, size.heightIn),
        }
      : { widthIn: size.widthIn, heightIn: size.heightIn };
  return {
    ...config,
    ...final,
    marginIn: fitMargin(config.marginIn, final.widthIn, final.heightIn),
  };
```

Then add this case to the reducer:

```ts
    case "setMargin":
      return {
        ...state,
        config: {
          ...config,
          marginIn: fitMargin(action.marginIn, config.widthIn, config.heightIn),
        },
      };
```

- [ ] **Step 4: Run tests and confirm they pass**

Run: `pnpm test`
Expected: PASS. Then run `npx tsc --noEmit` and expect no errors. Any test fixture that builds a full `LabelConfig` needs `marginIn: 0`.

- [ ] **Step 5: Verify and commit**

```bash
pnpm format && pnpm lint && pnpm format:check && npx tsc --noEmit && pnpm test && pnpm build
git add src/lib/configurator/types.ts src/lib/configurator/options.ts src/lib/configurator/shape-path.ts src/lib/configurator/shape-path.test.ts src/lib/configurator/state.ts src/lib/configurator/state.test.ts src/lib/configurator/margin.ts src/lib/configurator/margin.test.ts
git commit -m "feat: add an artwork margin to the label model

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Draw the margin and let customers pick it

**Files:**
- Create: `src/components/configurator/margin-picker.tsx`
- Modify: `src/components/configurator/options-panel.tsx`, `preview-stage.tsx`, `sheet-preview.tsx`, `label-texture.ts`, `price-summary.tsx`

**Interfaces:**
- Consumes from Task 1: `artBox`, `artPath`, `allowedMargins`, `MARGIN_PRESETS_IN`, `config.marginIn`, and the `setMargin` action.
- Produces: `MarginPicker({ config, dispatch })`. Its chip names are "Sin margen", "1/16 in", "1/8 in" and "1/4 in" when the unit is in. When the unit is cm they read "0.16 cm", "0.32 cm" and "0.64 cm".

- [ ] **Step 1: Create `src/components/configurator/margin-picker.tsx`**

```tsx
"use client";

import { Button } from "@/components/ui/button";
import { allowedMargins } from "@/lib/configurator/margin";
import { MARGIN_PRESETS_IN } from "@/lib/configurator/options";
import type { ConfiguratorAction } from "@/lib/configurator/state";
import type { LabelConfig, Unit } from "@/lib/configurator/types";
import { formatLength } from "@/lib/configurator/units";

const FRACTIONS = new Map<number, string>([
  [1 / 16, "1/16"],
  [1 / 8, "1/8"],
  [1 / 4, "1/4"],
]);

function marginLabel(marginIn: number, unit: Unit): string {
  if (marginIn === 0) return "Sin margen";
  return unit === "in"
    ? `${FRACTIONS.get(marginIn) ?? marginIn} in`
    : formatLength(marginIn, "cm");
}

interface MarginPickerProps {
  config: LabelConfig;
  dispatch: React.Dispatch<ConfiguratorAction>;
}

export function MarginPicker({ config, dispatch }: MarginPickerProps) {
  const allowed = allowedMargins(config.widthIn, config.heightIn);
  return (
    <fieldset className="space-y-2">
      <legend className="text-muted-foreground mb-2 text-xs font-semibold tracking-wide uppercase">
        Margen
      </legend>
      <div className="flex flex-wrap gap-2">
        {MARGIN_PRESETS_IN.map((m) => {
          const selected = m === config.marginIn;
          return (
            <Button
              key={m}
              type="button"
              size="sm"
              variant={selected ? "default" : "outline"}
              aria-pressed={selected}
              disabled={!allowed.includes(m)}
              onClick={() => dispatch({ type: "setMargin", marginIn: m })}
            >
              {marginLabel(m, config.unit)}
            </Button>
          );
        })}
      </div>
      <p className="text-muted-foreground text-xs">
        Espacio sin imprimir entre tu diseño y la orilla de la etiqueta. El
        tamaño y el precio no cambian.
      </p>
    </fieldset>
  );
}
```

In `options-panel.tsx`, import `MarginPicker` and render `<MarginPicker config={config} dispatch={dispatch} />` directly after `<SizePicker … />`.

- [ ] **Step 2: Inset the artwork in the 2D label stage** (`src/components/configurator/preview-stage.tsx`)
- Import `artBox` and `artPath` from `@/lib/configurator/margin`.
- In `<defs>`, add a second clip path next to `id("clip")`:

```tsx
        <clipPath id={id("art")}>
          <path d={artPath(config.shape, w, h, config.marginIn, x, y)} />
        </clipPath>
```

- Inside the label's clipped `<g>`, wrap the material/art group in the art clip, and give `DesignLayer` the art box instead of the full label box:

```tsx
        <g clipPath={`url(#${id("art")})`}>
          <g filter={`url(#${id("material")})`}>
            <DesignLayer
              shape={config.shape}
              asset={asset}
              {...artBox(w, h, config.marginIn, x, y)}
              sampleFill={`url(#${id("sample")})`}
            />
          </g>
        </g>
```

The base fill rect, grain, laminate overlay and shine keep covering the whole label. The border reads as material because the base rect is already the material colour.

- [ ] **Step 3: Inset the artwork on the sheet** (`src/components/configurator/sheet-preview.tsx`)
- Import `artBox` and `artPath`.
- In `<defs>`, add `<clipPath id={id("art")}><path d={artPath(config.shape, w, h, config.marginIn)} /></clipPath>`.
- In the `id("label")` group, wrap the material group in `<g clipPath={`url(#${id("art")})`}>…</g>`.
- Pass `{...artBox(w, h, config.marginIn)}` to `DesignLayer` instead of `x={0} y={0} w={w} h={h}`.

- [ ] **Step 4: Inset the artwork in the 3D texture.** Replace everything in `src/components/configurator/label-texture.ts` from `ctx.scale(PX_PER_IN, PX_PER_IN);` to the end of `renderLabelTexture` with:

```ts
  ctx.scale(PX_PER_IN, PX_PER_IN);
  ctx.clip(new Path2D(shapePath(config.shape, w, h)));
  ctx.fillStyle = BASE_COLORS[config.material];
  ctx.fillRect(0, 0, w, h);

  // The artwork sits inside the margin; the border stays the material colour.
  const box = artBox(w, h, config.marginIn);
  ctx.save();
  ctx.clip(new Path2D(artPath(config.shape, w, h, config.marginIn)));
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;

  if (asset?.kind === "image") {
    const img = await loadHtmlImage(asset.src);
    // viewBox-only SVGs report naturalWidth 0; the loader's sizes carry a fallback.
    const scale = Math.max(box.w / asset.widthPx, box.h / asset.heightPx);
    const dw = asset.widthPx * scale;
    const dh = asset.heightPx * scale;
    ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
  } else if (!asset) {
    const gradient = ctx.createLinearGradient(
      box.x,
      box.y,
      box.x + box.w,
      box.y + box.h,
    );
    gradient.addColorStop(0, "#ff7a45");
    gradient.addColorStop(1, "#ffc24b");
    ctx.fillStyle = gradient;
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 ${Math.min(box.w, box.h) * 0.2}px system-ui, sans-serif`;
    ctx.fillText("TU MARCA", cx, cy, box.w * 0.9);
  } else {
    ctx.fillStyle = "#e7e5e0";
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.fillStyle = "#444";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `600 ${Math.min(box.w, box.h) * 0.09}px system-ui, sans-serif`;
    ctx.fillText(asset.fileName, cx, cy, box.w * 0.9);
  }
  ctx.restore();

  return canvas;
}
```

Import `artBox` and `artPath` from `@/lib/configurator/margin`. If the current file still contains a different base-fill block, the snippet above replaces it.

- [ ] **Step 5: Add the margin to the order summary** (`price-summary.tsx`). In `rows`, after the `"Tamaño"` row, add:

```ts
    [
      "Margen",
      config.marginIn === 0
        ? "Sin margen"
        : formatLength(config.marginIn, config.unit),
    ],
```

- [ ] **Step 6: Verify**

```bash
pnpm format && pnpm lint && pnpm format:check && npx tsc --noEmit && pnpm test && pnpm build
```

All of these must pass. Then take screenshots with a throwaway Playwright script against the dev server. Use headless Chromium with `--use-angle=swiftshader` and a 1440×900 viewport, and click "1/4 in" first in each case:

1. Etiqueta view, default 3×2 rounded.
2. The same with "Círculo".
3. The Planilla view.
4. The 3D dialog with "Planilla".

Expected: in every screenshot the orange sample sits inside an even white border, concentric with the label's shape, and the cut line stays at the label's edge. Save the screenshots to the SDD workspace's `shots/` folder, look at them, and describe them honestly. Delete the script afterwards.

- [ ] **Step 7: Commit**

```bash
git add src/components/configurator/margin-picker.tsx src/components/configurator/options-panel.tsx src/components/configurator/preview-stage.tsx src/components/configurator/sheet-preview.tsx src/components/configurator/label-texture.ts src/components/configurator/price-summary.tsx
git commit -m "feat: let customers add a margin around their design

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Sheet-based quantity chips and minimum snapping

**Files:**
- Create: `src/lib/configurator/quantity.ts`, `src/lib/configurator/quantity.test.ts`
- Modify: `src/lib/configurator/label-count.ts`, `src/lib/configurator/label-count.test.ts`, `src/lib/configurator/options.ts` (remove `LABEL_PRESETS`), `src/components/configurator/quantity-input.tsx`, `src/components/configurator/options-panel.tsx`, `e2e/configurator.spec.ts`

**Interfaces:**
- Consumes: `MIN_SHEETS` (pricing-config), `Quote.perSheet`, `MAX_LABELS`.
- Produces:
  - `PRESET_SHEETS = [40, 50, 100, 200]`
  - `minLabels(perSheet)`
  - `labelPresets(perSheet)`
  - `effectiveLabels(requested, perSheet)`
  - `parseLabelCount(text): { ok: true; value: number } | { ok: false; reason: "invalid" | "over-cap" }`
  - `QuantityInput({ requested, quote, onChange })`
  - test id `quantity-minimum`

- [ ] **Step 1: Write the failing tests**

`src/lib/configurator/quantity.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { effectiveLabels, labelPresets, minLabels } from "./quantity";

describe("quantity", () => {
  it("needs 40 sheets' worth of labels", () => {
    expect(minLabels(21)).toBe(840);
  });

  it("offers 40, 50, 100 and 200 sheets as label counts", () => {
    expect(labelPresets(21)).toEqual([840, 1050, 2100, 4200]);
    expect(labelPresets(0)).toEqual([]);
  });

  it("raises a request below the minimum and keeps larger ones", () => {
    expect(effectiveLabels(100, 21)).toBe(840);
    expect(effectiveLabels(1000, 21)).toBe(1000);
  });
});
```

Replace `src/lib/configurator/label-count.test.ts` with:

```ts
import { describe, expect, it } from "vitest";
import { parseLabelCount } from "./label-count";

describe("parseLabelCount", () => {
  it.each([
    ["1,000", 1000],
    ["2500", 2500],
    ["1 000", 1000],
    [" 840 ", 840],
    ["1,000,000", 1000000],
  ])("reads %j as %d", (text, value) => {
    expect(parseLabelCount(text)).toEqual({ ok: true, value });
  });

  it.each(["1.5", "1,5", "12,34", "1,0000", "abc", "", "0", "-5"])(
    "rejects %j as invalid",
    (text) => {
      expect(parseLabelCount(text)).toEqual({ ok: false, reason: "invalid" });
    },
  );

  it.each(["1000001", "2,000,000"])("flags %j as over the cap", (text) => {
    expect(parseLabelCount(text)).toEqual({ ok: false, reason: "over-cap" });
  });
});
```

Run: `pnpm test`
Expected: FAIL. `./quantity` is missing, and `parseLabelCount` still returns numbers.

- [ ] **Step 2: Implement the pure helpers**

`src/lib/configurator/quantity.ts`:

```ts
import { MIN_SHEETS } from "./pricing-config";

/** Quick-pick quantities in sheets, shown as label counts for the current size. */
export const PRESET_SHEETS: readonly number[] = [MIN_SHEETS, 50, 100, 200];

export function minLabels(perSheet: number): number {
  return MIN_SHEETS * perSheet;
}

export function labelPresets(perSheet: number): number[] {
  return perSheet > 0 ? PRESET_SHEETS.map((sheets) => sheets * perSheet) : [];
}

/** What the order is for: the customer's request, raised to the minimum. */
export function effectiveLabels(requested: number, perSheet: number): number {
  return Math.max(requested, minLabels(perSheet));
}
```

Replace `src/lib/configurator/label-count.ts` with:

```ts
import { MAX_LABELS } from "./options";

export type LabelCountResult =
  | { ok: true; value: number }
  | { ok: false; reason: "invalid" | "over-cap" };

/**
 * Parses a label count typed by a customer: digits with optional es-MX
 * thousands separators (commas or spaces). Decimals, text and zero are
 * invalid; counts above MAX_LABELS are flagged so the UI can ask the
 * customer to contact us.
 */
export function parseLabelCount(text: string): LabelCountResult {
  const trimmed = text.trim();
  if (!/^\d{1,3}(?:[, ]\d{3})+$|^\d+$/.test(trimmed)) {
    return { ok: false, reason: "invalid" };
  }
  const value = Number.parseInt(trimmed.replace(/[, ]/g, ""), 10);
  if (value <= 0) return { ok: false, reason: "invalid" };
  if (value > MAX_LABELS) return { ok: false, reason: "over-cap" };
  return { ok: true, value };
}
```

Run: `pnpm test`. The new tests pass. `tsc` will now flag `quantity-input.tsx`, which Step 3 fixes.

- [ ] **Step 3: Replace `src/components/configurator/quantity-input.tsx`**

```tsx
"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseLabelCount } from "@/lib/configurator/label-count";
import { MAX_LABELS } from "@/lib/configurator/options";
import type { Quote } from "@/lib/configurator/pricing";
import { MIN_SHEETS } from "@/lib/configurator/pricing-config";
import {
  effectiveLabels,
  labelPresets,
  minLabels,
} from "@/lib/configurator/quantity";

const count = (n: number) => n.toLocaleString("es-MX");

interface QuantityInputProps {
  /** The customer's own number; the order uses at least the sheet minimum. */
  requested: number;
  quote: Quote;
  onChange: (labels: number) => void;
}

/**
 * Render with `key={`${requested}-${quote.perSheet}`}` so the draft resets
 * when the request or the size changes elsewhere.
 */
export function QuantityInput({
  requested,
  quote,
  onChange,
}: QuantityInputProps) {
  const minimum = minLabels(quote.perSheet);
  const effective = effectiveLabels(requested, quote.perSheet);
  const [draft, setDraft] = useState(count(effective));
  const [overCap, setOverCap] = useState(false);

  const commit = () => {
    const result = parseLabelCount(draft);
    if (result.ok) {
      setOverCap(false);
      onChange(result.value);
      setDraft(count(Math.max(result.value, minimum)));
    } else {
      setOverCap(result.reason === "over-cap");
      setDraft(count(effective));
    }
  };

  return (
    <fieldset className="space-y-2">
      <legend className="text-muted-foreground mb-2 text-xs font-semibold tracking-wide uppercase">
        Cantidad
      </legend>
      <label htmlFor="labels-input" className="text-xs font-medium">
        ¿Cuántas etiquetas necesitas?
      </label>
      <Input
        id="labels-input"
        inputMode="numeric"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
        }}
      />
      {overCap ? (
        <p className="text-xs text-amber-600 dark:text-amber-400">
          Para más de {count(MAX_LABELS)} etiquetas, contáctanos para una
          cotización.
        </p>
      ) : null}
      {quote.fits && requested < minimum ? (
        <p
          className="text-xs text-amber-600 dark:text-amber-400"
          data-testid="quantity-minimum"
        >
          Mínimo para esta medida: {MIN_SHEETS} planillas ({count(minimum)}{" "}
          etiquetas).
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {labelPresets(quote.perSheet).map((preset) => (
          <Button
            key={preset}
            type="button"
            size="xs"
            variant={preset === effective ? "secondary" : "ghost"}
            aria-pressed={preset === effective}
            onClick={() => onChange(preset)}
          >
            {count(preset)}
          </Button>
        ))}
      </div>
      <p
        className="text-muted-foreground text-xs"
        aria-live="polite"
        data-testid="quantity-summary"
      >
        {quote.fits ? (
          <>
            Recibes <strong>{count(quote.labelsDelivered)}</strong> etiquetas en{" "}
            <strong>{count(quote.sheets)}</strong> planillas ({quote.perSheet}{" "}
            por planilla).
          </>
        ) : (
          "Tu etiqueta no cabe en la planilla; reduce el tamaño."
        )}
      </p>
    </fieldset>
  );
}
```

In `options-panel.tsx`, render:

```tsx
      <QuantityInput
        key={`${config.labels}-${quote.perSheet}`}
        requested={config.labels}
        quote={quote}
        onChange={(labels) => dispatch({ type: "setLabels", labels })}
      />
```

Remove `LABEL_PRESETS` from `options.ts`, and remove any import of it.

Run: `grep -rn "LABEL_PRESETS\|belowMinimum" src`. `belowMinimum` may remain in `pricing.ts`/`Quote` and its tests, but no component should still use `LABEL_PRESETS`.

- [ ] **Step 4: Update the e2e suite** (`e2e/configurator.spec.ts`)

In `"configure a label from upload to demo checkout"`:
- Change the option loop to `["BOPP blanco", "Laminado mate", "Círculo"]`.
- After the loop, add a quantity change:

```ts
  const labelsInput = page.getByLabel("¿Cuántas etiquetas necesitas?");
  await labelsInput.fill("5000");
  await labelsInput.press("Enter");
  await expect(total).not.toHaveText(previous ?? "");
```

Replace `"small orders are charged the 40-sheet minimum"` with:

```ts
test("small orders snap up to the 40-sheet minimum", async ({ page }) => {
  await openConfigurator(page);
  const input = page.getByLabel("¿Cuántas etiquetas necesitas?");
  await input.fill("100");
  await input.press("Enter");
  await expect(input).toHaveValue("840");
  await expect(page.getByTestId("quantity-minimum")).toHaveText(
    "Mínimo para esta medida: 40 planillas (840 etiquetas).",
  );
});

test("quantity chips are whole-sheet amounts for the size", async ({
  page,
}) => {
  await openConfigurator(page);
  for (const chip of ["840", "1,050", "2,100", "4,200"]) {
    await expect(
      page.getByRole("button", { name: chip, exact: true }),
    ).toBeVisible();
  }
  await page.getByRole("button", { name: "2,100", exact: true }).click();
  await expect(page.getByTestId("quantity-summary")).toHaveText(
    "Recibes 2,100 etiquetas en 100 planillas (21 por planilla).",
  );
});

test("the margin shrinks to fit small labels", async ({ page }) => {
  await openConfigurator(page);
  const quarter = page.getByRole("button", { name: "1/4 in", exact: true });
  await quarter.click();
  await expect(quarter).toHaveAttribute("aria-pressed", "true");
  const width = page.getByLabel("Ancho (in)");
  await width.fill("0.6");
  await width.press("Enter");
  await expect(quarter).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "1/8 in", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
});
```

Run: `pnpm build && pnpm test:e2e`
Expected: 10 passed.

- [ ] **Step 5: Verify and commit**

```bash
pnpm format && pnpm lint && pnpm format:check && npx tsc --noEmit && pnpm test && pnpm build && pnpm test:e2e
git add src/lib/configurator/quantity.ts src/lib/configurator/quantity.test.ts src/lib/configurator/label-count.ts src/lib/configurator/label-count.test.ts src/lib/configurator/options.ts src/components/configurator/quantity-input.tsx src/components/configurator/options-panel.tsx e2e/configurator.spec.ts
git commit -m "feat: offer whole-sheet quantities and snap to the minimum

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
