# Designer Simplification Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a "back to my design's size" button to the digital configurator, and make the laser designer ratio-free, sheet-only and text-light.

**Architecture:** The configurator reducer remembers the size it fitted to the artwork (`designSizeIn`) and gains a `resetToDesignSize` action; `SizePicker` shows a button when the size differs. In the laser designer, `fitBadge` gains a "perfect" result, the sheet becomes one SVG that repeats the design with `<symbol>`/`<use>`, format cards show only that sheet, the fit choice shows only on a shape mismatch, the template link moves under the upload box, and ratio helpers and the Etiqueta/Hoja toggle are deleted.

**Tech Stack:** Next.js 16, React 19, Tailwind 4, vitest, Playwright.

Spec: `docs/superpowers/specs/2026-12-07-designer-simplification-design.md`

## Global Constraints

- Copy in Spanish (Mexico), code in English.
- **Do not commit** (`.claude/skills/shipping-changes/SKILL.md`): leave an uncommitted diff for review and `/code-review`.
- No ratios ("x : y") anywhere in the laser UI.
- Badge texts exactly: "✓ Cabe perfecto", "La más parecida", "Quedan bordes", "Se recorta".
- Fit option titles exactly: "Que se vea completo", "Que llene la etiqueta".
- Button text: "Usar el tamaño de mi diseño (<w> × <h> <unit>)" via `formatLength`.
- Size comparison tolerance: 0.001 in.
- Before done: `pnpm test`, `pnpm lint`, `pnpm format:check`, `npx tsc --noEmit`, `pnpm build`, `pnpm test:e2e`.

---

### Task 1: Digital — remember and restore the design's size

**Files:** Modify `src/lib/configurator/state.ts`, `src/components/configurator/size-picker.tsx`, `src/components/configurator/options-panel.tsx`; Test `src/lib/configurator/state.test.ts`, `e2e/configurator.spec.ts`.

**Produces:** `ConfiguratorState.designSizeIn: { widthIn: number; heightIn: number } | null`; `designSizeFor(asset: DesignAsset, widthIn: number): { widthIn; heightIn } | null`; action `{ type: "resetToDesignSize" }`; `designSizeTarget(state): { widthIn; heightIn } | null` (the size a reset would give, after shape rules and clamping); `SizePicker` prop `designSize`.

- [ ] **Step 1: Failing unit tests** (append to `state.test.ts`):

```ts
describe("design size", () => {
  it("remembers the size fitted to the artwork and restores it", () => {
    const loaded = configuratorReducer(initialState, {
      type: "assetLoaded",
      asset: image({ physicalSizeIn: { width: 3, height: 2 } }),
    });
    expect(loaded.designSizeIn).toEqual({ widthIn: 3, heightIn: 2 });
    const changed = configuratorReducer(loaded, { type: "setWidth", widthIn: 5 });
    expect(designSizeTarget(changed)).toEqual({ widthIn: 3, heightIn: 2 });
    const reset = configuratorReducer(changed, { type: "resetToDesignSize" });
    expect(reset.config).toMatchObject({ widthIn: 3, heightIn: 2 });
  });

  it("uses the pixel proportion when the file has no physical size", () => {
    expect(designSizeFor(image({ widthPx: 1000, heightPx: 500 }), 3)).toEqual({
      widthIn: 3,
      heightIn: 1.5,
    });
  });

  it("knows the design size when a cart line is restored", () => {
    const restored = configuratorReducer(initialState, {
      type: "restore",
      config: { ...initialState.config, widthIn: 4, heightIn: 4 },
      asset: image({ physicalSizeIn: { width: 3, height: 2 } }),
    });
    expect(restored.config).toMatchObject({ widthIn: 4, heightIn: 4 });
    expect(restored.designSizeIn).toEqual({ widthIn: 3, heightIn: 2 });
  });

  it("has nothing to restore without a design", () => {
    expect(designSizeTarget(initialState)).toBeNull();
    expect(
      configuratorReducer(initialState, { type: "resetToDesignSize" }),
    ).toBe(initialState);
  });
});
```

(Add `designSizeFor, designSizeTarget` to the `./state` import.)

- [ ] **Step 2:** `pnpm test src/lib/configurator/state` → FAIL.

- [ ] **Step 3: Implement in `state.ts`.**
  - `ConfiguratorState` + `designSizeIn: { widthIn: number; heightIn: number } | null;` and `initialState.designSizeIn = null`.
  - Action union + `| { type: "resetToDesignSize" }`.
  - Add:

```ts
/** The size that fits the artwork: its own size (PDF) or its proportion at `widthIn`, within the limits. */
export function designSizeFor(
  asset: DesignAsset,
  widthIn: number,
): { widthIn: number; heightIn: number } | null {
  if (asset.kind !== "image") return null;
  const wanted = asset.physicalSizeIn
    ? { widthIn: asset.physicalSizeIn.width, heightIn: asset.physicalSizeIn.height }
    : { widthIn, heightIn: (widthIn * asset.heightPx) / asset.widthPx };
  return fitAspectIn(wanted.widthIn, wanted.heightIn);
}

/** The label size "Usar el tamaño de mi diseño" would set; null without a design. */
export function designSizeTarget(
  state: ConfiguratorState,
): { widthIn: number; heightIn: number } | null {
  const d = state.designSizeIn;
  if (!d) return null;
  const c = withSize(state.config, d.widthIn, d.heightIn, "width");
  return { widthIn: c.widthIn, heightIn: c.heightIn };
}
```

  - `assetLoaded`: replace the inline `wanted`/`fit` with `const fit = designSizeFor(asset, config.widthIn);` and `if (fit) next = withSize(config, fit.widthIn, fit.heightIn, "width");`; return `designSizeIn: fit`.
  - `restore`: add `designSizeIn: designSizeFor(action.asset, action.config.widthIn)`.
  - New case:

```ts
    case "resetToDesignSize": {
      const d = state.designSizeIn;
      if (!d) return state;
      return { ...state, config: withSize(config, d.widthIn, d.heightIn, "width") };
    }
```

- [ ] **Step 4:** `pnpm test src/lib/configurator` → PASS.

- [ ] **Step 5: UI.** `SizePicker` takes `designSize: { widthIn: number; heightIn: number } | null`. Under the size inputs (before the hint):

```tsx
      {designSize &&
      (Math.abs(designSize.widthIn - config.widthIn) > 0.001 ||
        Math.abs(designSize.heightIn - config.heightIn) > 0.001) ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full"
          data-testid="reset-design-size"
          onClick={() => {
            setHint(null);
            dispatch({ type: "resetToDesignSize" });
          }}
        >
          <RotateCcwIcon data-icon="inline-start" />
          Usar el tamaño de mi diseño (
          {isCircle
            ? formatLength(designSize.widthIn, config.unit)
            : `${formatLength(designSize.widthIn, config.unit)} × ${formatLength(designSize.heightIn, config.unit)}`}
          )
        </Button>
      ) : null}
```

  `options-panel.tsx`: `<SizePicker config={config} designSize={designSizeTarget(state)} dispatch={dispatch} />` (import `designSizeTarget`).

- [ ] **Step 6: E2E** (append to `e2e/configurator.spec.ts`):

```ts
test("the size goes back to the design's own size", async ({ page }) => {
  await openConfigurator(page);
  await upload(page, {
    name: "logo-3x2.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(216, 144),
  });
  const width = page.getByLabel(/^Ancho/);
  await expect(width).toHaveValue("3");
  const reset = page.getByTestId("reset-design-size");
  await expect(reset).toHaveCount(0);
  await width.fill("5");
  await width.press("Enter");
  await expect(reset).toContainText("Usar el tamaño de mi diseño (3 × 2");
  await reset.click();
  await expect(width).toHaveValue("3");
  await expect(page.getByLabel(/^Alto/)).toHaveValue("2");
  await expect(reset).toHaveCount(0);
});
```

- [ ] **Step 7:** `pnpm test:e2e e2e/configurator.spec.ts` → PASS; `npx tsc --noEmit`, `pnpm lint`.

---

### Task 2: Laser — badges in plain words; delete ratio helpers

**Files:** Modify `src/lib/laser/fit.ts`, `src/lib/laser/fit-text.ts`, `src/lib/laser/fit.test.ts`.

**Produces:** `type FitBadge = "perfect" | "closest" | "bordes" | "recorte"`; `FIT_BADGE_TEXT`; `fitBadge(designRatio, format, fit, bestId): FitBadge`; `fitDirection(designRatio, format): "wider" | "taller" | null` (null = same shape); `FIT_MODES_TEXT` with the new titles; `fitOptionNote(mode, direction): string`.

- [ ] **Step 1: Tests.** In `fit.test.ts` delete the `formatRatio`, `designShape`, `designRatioText`, `fitSentence` blocks and their imports; replace the `fitBadge` expectations with:

```ts
describe("fitBadge", () => {
  const f = (id: string) => LASER_FORMATS.find((x) => x.id === id)!;
  it("is perfect on a format with the design's shape", () => {
    expect(fitBadge(1.5, f("50"), "contain", "50")).toBe("perfect");
  });
  it("marks the closest format when none matches", () => {
    expect(fitBadge(1.35, f("50"), "contain", "50")).toBe("closest");
  });
  it("says what happens on the others", () => {
    expect(fitBadge(1.35, f("30"), "contain", "50")).toBe("bordes");
    expect(fitBadge(1.35, f("30"), "cover", "50")).toBe("recorte");
  });
  it("words them plainly", () => {
    expect(FIT_BADGE_TEXT).toEqual({
      perfect: "✓ Cabe perfecto",
      closest: "La más parecida",
      bordes: "Quedan bordes",
      recorte: "Se recorta",
    });
  });
});

describe("fitDirection and fit notes", () => {
  const f = (id: string) => LASER_FORMATS.find((x) => x.id === id)!;
  it("tells which way the design differs", () => {
    expect(fitDirection(1.5, f("50"))).toBeNull();
    expect(fitDirection(4, f("50"))).toBe("wider");
    expect(fitDirection(0.5, f("50"))).toBe("taller");
  });
  it("explains each option for that direction", () => {
    expect(fitOptionNote("contain", "wider")).toBe("Queda espacio en blanco arriba y abajo.");
    expect(fitOptionNote("contain", "taller")).toBe("Queda espacio en blanco a los lados.");
    expect(fitOptionNote("cover", "wider")).toBe("Se recorta un poco a los lados.");
    expect(fitOptionNote("cover", "taller")).toBe("Se recorta un poco arriba y abajo.");
  });
});
```

(Keep the `bestFormatId`, `matchesRatio`, `designRatioOf` tests.)

- [ ] **Step 2:** `pnpm test src/lib/laser/fit` → FAIL.
- [ ] **Step 3: Implement.** In `fit.ts`: delete `formatRatio`, `fitSentence`, `designShape`, `DesignShape`, `SIMPLE_TOLERANCE`, `designRatioText`. Replace the badge code with:

```ts
export type FitBadge = "perfect" | "closest" | "bordes" | "recorte";

export const FIT_BADGE_TEXT: Record<FitBadge, string> = {
  perfect: "✓ Cabe perfecto",
  closest: "La más parecida",
  bordes: "Quedan bordes",
  recorte: "Se recorta",
};

export function fitBadge(
  designRatio: number,
  format: LaserFormat,
  fit: FitMode,
  bestId: LaserFormatId,
): FitBadge {
  if (matchesRatio(designRatio, labelRatio(format))) return "perfect";
  if (format.id === bestId) return "closest";
  return fit === "contain" ? "bordes" : "recorte";
}

/** How the design differs from the label; null when it has the label's shape. */
export function fitDirection(
  designRatio: number,
  format: LaserFormat,
): "wider" | "taller" | null {
  const label = labelRatio(format);
  if (matchesRatio(designRatio, label)) return null;
  return designRatio > label ? "wider" : "taller";
}
```

  In `fit-text.ts` replace the file with:

```ts
import type { FitMode } from "./fit";

export const FIT_MODES_TEXT: Record<FitMode, string> = {
  contain: "Que se vea completo",
  cover: "Que llene la etiqueta",
};

/** What each choice does, for a design wider or taller than the label. */
export function fitOptionNote(
  mode: FitMode,
  direction: "wider" | "taller",
): string {
  if (mode === "contain") {
    return direction === "wider"
      ? "Queda espacio en blanco arriba y abajo."
      : "Queda espacio en blanco a los lados.";
  }
  return direction === "wider"
    ? "Se recorta un poco a los lados."
    : "Se recorta un poco arriba y abajo.";
}
```

  (Move the `fitOptionNote` test import to `./fit-text`.)
- [ ] **Step 4:** `pnpm test src/lib/laser` → PASS. (`tsc` fails in the components until Tasks 3–4.)

---

### Task 3: Laser — the sheet as one SVG

**Files:** Modify `src/components/laser/label-preview.tsx`.

**Produces:** `SheetArt({ asset, format, fit, className, style, testId })` renders one `<svg>`; `data-labels={format.perSheet}` on it; each label is a `<use>` of a `<symbol>` (when the asset is an image) over a label outline `<rect>`.

- [ ] **Step 1: Implement `SheetArt`** (keep its props; `FittedSheet` unchanged):

```tsx
export function SheetArt({
  asset,
  format,
  fit,
  className,
  style,
  testId = "laser-sheet",
}: {
  asset: DesignAsset | null;
  format: LaserFormat;
  fit: FitMode;
  className?: string;
  style?: CSSProperties;
  testId?: string | null;
}) {
  const id = useId();
  const rects = labelRects(format);
  const w = format.labelWidthIn;
  const h = format.labelHeightIn;
  const r = format.cornerRadiusIn;
  const art = asset?.kind === "image" ? asset.src : null;
  return (
    <svg
      viewBox={`0 0 ${LETTER_IN.width} ${LETTER_IN.height}`}
      className={cn(
        "bg-paper border-paper-foreground/15 mx-auto block w-full max-w-sm border shadow-sm",
        className,
      )}
      style={{ aspectRatio: `${LETTER_IN.width} / ${LETTER_IN.height}`, ...style }}
      data-testid={testId ?? undefined}
      data-labels={format.perSheet}
      aria-hidden
    >
      <defs>
        <clipPath id={`${id}-clip`}>
          <rect width={w} height={h} rx={r} />
        </clipPath>
        {art ? (
          // One decoded image, placed at every label with <use>.
          <symbol id={`${id}-art`} viewBox={`0 0 ${w} ${h}`}>
            <g clipPath={`url(#${id}-clip)`}>
              <image
                href={art}
                width={w}
                height={h}
                preserveAspectRatio={
                  fit === "cover" ? "xMidYMid slice" : "xMidYMid meet"
                }
              />
            </g>
          </symbol>
        ) : null}
      </defs>
      {rects.map((p, i) => (
        <g key={i} transform={`translate(${p.x} ${p.y})`}>
          <rect
            width={w}
            height={h}
            rx={r}
            className={art ? "fill-paper" : "fill-brand/10"}
            stroke="currentColor"
            strokeOpacity={0.15}
            strokeWidth={0.01}
          />
          {art ? (
            <use href={`#${id}-art`} width={w} height={h} data-label />
          ) : null}
        </g>
      ))}
    </svg>
  );
}
```

  Import `useId` from react. (`labelRects` rects carry `x, y, w, h` in inches — the same as today.) Remove `LabelPlaceholder`'s use from `SheetArt` (it stays for `LabelArt`).

- [ ] **Step 2:** `npx tsc --noEmit` on this file's users is checked after Task 4.

---

### Task 4: Laser designer — sheet-only cards, fit box only when needed, template under upload

**Files:** Modify `src/components/laser/format-picker.tsx`, `src/components/laser/laser-designer.tsx`; Test `e2e/laser.spec.ts`.

- [ ] **Step 1: `format-picker.tsx`.** Delete `DesignRatio` and its use; delete imports of `formatRatio`, `designRatioText`, `designShape`, `DESIGN_SHAPE_TEXT`, `FittedLabel`. Each card body becomes:

```tsx
              <SheetArt
                asset={asset}
                format={f}
                fit={fit}
                testId={null}
                className="mx-auto h-24 w-auto max-w-none shadow-xs"
              />
              <span className="text-muted-foreground mt-1 text-xs">
                <span className="text-foreground text-xl font-bold tabular-nums">
                  {f.perSheet}
                </span>{" "}
                por hoja
              </span>
              <span className="text-muted-foreground text-xs leading-tight">
                {formatSize(f.labelWidthIn, f.labelHeightIn)} · {f.name}
              </span>
              {badge ? (
                <span
                  data-testid="fit-badge"
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap",
                    badge === "perfect"
                      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                      : badge === "closest"
                        ? "border border-emerald-500/40 text-emerald-700 dark:text-emerald-400"
                        : "bg-amber-500/10 text-amber-700 dark:text-amber-400",
                  )}
                >
                  {FIT_BADGE_TEXT[badge]}
                </span>
              ) : null}
```

  (`badge` = `ratio !== null && best ? fitBadge(ratio, f, fit, best) : null`; drop `sameShape` and the "Diseño ideal" span.)

- [ ] **Step 2: `laser-designer.tsx`.**
  - Step 2 title "Elige tu etiqueta" → "¿Cuántas por hoja?".
  - Replace `FitNote` with:

```tsx
/** Only when the design's shape differs from the label: how to place it. */
function FitChoice({
  asset,
  ratio,
  format,
  fit,
  onFit,
}: {
  asset: DesignAsset | null;
  ratio: number | null;
  format: LaserFormat;
  fit: FitMode;
  onFit: (fit: FitMode) => void;
}) {
  if (!asset) return null;
  const size = sizeText(format);
  if (ratio === null) {
    return (
      <p className="text-sm font-medium text-amber-700 dark:text-amber-400" data-testid="fit-note">
        No podemos medir tu archivo; revisa que mida {size}.
      </p>
    );
  }
  const direction = fitDirection(ratio, format);
  if (!direction) return null;
  return (
    <div className="bg-muted/40 space-y-3 rounded-xl border p-4 text-sm" data-testid="fit-note">
      <p className="font-medium text-pretty">
        Tu diseño no tiene la misma forma que la etiqueta de {size}.
      </p>
      <p className="text-muted-foreground">Elige cómo acomodarlo:</p>
      <div role="radiogroup" aria-label="Cómo acomodar tu diseño" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {(["contain", "cover"] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={fit === mode}
            onClick={() => onFit(mode)}
            className={cn(
              "bg-card hover:border-foreground/30 focus-visible:ring-ring/50 flex items-center gap-3 rounded-lg border px-3 py-2 text-left outline-none focus-visible:ring-3",
              fit === mode && "border-brand ring-brand/20 hover:border-brand ring-2",
            )}
          >
            <FittedLabel asset={asset} format={format} fit={mode} className="h-10 w-16 shrink-0" />
            <span className="min-w-0">
              <span className="block font-medium">{FIT_MODES_TEXT[mode]}</span>
              <span className="text-muted-foreground block text-xs">
                {fitOptionNote(mode, direction)}
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
```

    and render `<FitChoice … />` where `<FitNote … />` was.
  - Step 1: after `<FileDrop … />`, when `!asset`:

```tsx
            {!asset ? (
              <p className="text-muted-foreground mt-3 text-sm">
                ¿Aún no tienes diseño?{" "}
                <a
                  href={`/api/laser/plantilla/${format.id}`}
                  download
                  className="text-brand-ink font-medium underline-offset-4 hover:underline"
                  data-testid="template-link"
                >
                  Descarga una plantilla
                </a>{" "}
                con el tamaño exacto de la etiqueta.
              </p>
            ) : null}
```

  - Preview: delete the `view` state, its `setView(...)` calls, the "Etiqueta / Hoja" button group and the `view === "label"` branch; always render `<FittedSheet … />`; the caption is always `Hoja carta · ${format.perSheet} etiquetas` (keep its testid).
  - Remove now-unused imports (`DownloadIcon`, `Link` if unused, `fitSentence`, `formatRatio`, `matchesRatio` if unused) and add `fitDirection`, `fitOptionNote`.

- [ ] **Step 3: E2E.** Update `e2e/laser.spec.ts` to the new UI: replace `"✓ Encaja mejor"` with `"✓ Cabe perfecto"`; remove assertions on `design-ratio`, `ideal-ratio`, `fit-sentence`, `blank-sheets-link`, the "Hoja"/"Etiqueta" buttons and their captions; for the matching 3:2 design assert `await expect(page.getByTestId("fit-note")).toHaveCount(0)`; add:

```ts
test("the designer speaks in sheets and shapes, not ratios", async ({ page }) => {
  await page.goto("/etiquetas-laser");
  await page.waitForLoadState("networkidle");
  await expect(page.getByTestId("template-link")).toBeVisible();
  await page.getByTestId("file-input").setInputFiles({
    name: "wide.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(400, 100),
  });
  await expect(page.getByTestId("file-card")).toBeVisible();
  await expect(page.getByTestId("template-link")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText(/\d(\.\d+)? : \d/);
  // Every card draws the design in each of its labels.
  for (const n of [1, 2, 30, 50, 80]) {
    const sheet = page.getByTestId(`laser-format-${n}`).locator("svg");
    await expect(sheet.locator("use")).toHaveCount(n);
  }
  await page.getByTestId("laser-format-30").click();
  const note = page.getByTestId("fit-note");
  await expect(note).toContainText("no tiene la misma forma");
  await expect(note.getByRole("radio", { name: /Que se vea completo/ })).toBeVisible();
  await expect(note.getByRole("radio", { name: /Que llene la etiqueta/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Etiqueta" })).toHaveCount(0);
});
```

- [ ] **Step 4:** `pnpm test:e2e e2e/laser.spec.ts` → PASS; then the full check: `pnpm test`, `pnpm lint`, `pnpm format`, `pnpm format:check`, `npx tsc --noEmit`, `pnpm build`, `pnpm test:e2e`. Update CLAUDE.md's laser paragraph: replace "recommends the format that fits its aspect ratio (3% tolerance…) and offers "Completo, con bordes" or "Llenar y recortar"" with "marks the format whose label has the design's shape ("✓ Cabe perfecto", 3% tolerance; rules in `src/lib/laser/fit.ts`, copy in `fit-text.ts`) and, only when the shape differs, offers "Que se vea completo" or "Que llene la etiqueta""; and "Blank templates download from…" with "A template link (PDF) shows under the upload box until a design is uploaded; the route also serves `?tipo=png`." Leave uncommitted.
