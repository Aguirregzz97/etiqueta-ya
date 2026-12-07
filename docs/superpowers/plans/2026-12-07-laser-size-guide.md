# Laser Size Guide Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A "¿Cómo hago que mi diseño encaje?" dialog and measurement lines on the laser preview.

**Architecture:** Pure text/size helpers in `src/lib/laser/size-guide.ts`; a `SizeGuideDialog` client component opened from two links; a shared SVG `Dimension` component; `SheetArt` gains `measures`, and a new `MeasuredLabel` draws the "Una etiqueta" view; a "Medidas" toggle in the designer.

**Tech Stack:** React 19, vendored `dialog` (`@base-ui/react`), SVG, vitest, Playwright.

Spec: `docs/superpowers/specs/2026-12-07-laser-size-guide-design.md`

## Global Constraints

- Laser designer only; copy in Spanish (Mexico).
- **Do not commit** (shipping-changes): uncommitted diff for review and `/code-review`.
- px at 300 dpi: `Math.round(in × 300)`; cm: `in × 2.54` to 2 decimals (trailing zeros trimmed).
- Inches shown with `prettyInches` + "″".
- Before done: `pnpm test`, `pnpm lint`, `pnpm format:check`, `npx tsc --noEmit`, `pnpm build`, `pnpm test:e2e`.

### Task 1: Size-guide helpers (`src/lib/laser/size-guide.ts` + test)

- [ ] Tests first: `shapeSentence(2.625, 1)` → "Una etiqueta de 2⅝ × 1″ es 2.6 veces más ancha que alta."; `shapeSentence(8.5, 11)` → "… 8½ × 11″ es 1.3 veces más alta que ancha."; `shapeSentence(2, 2)` → "… 2 × 2″ es cuadrada."; `exactSizes(2.625, 1)` → `{ inches: "2⅝ × 1 in", cm: "6.67 × 2.54 cm", px: "788 × 300 px" }`; `fixAdvice("wider")` / `("taller")` / `(null)` per spec; `ratioLabel(2.625, 1)` → "2.63 : 1", `ratioLabel(1.5, 1)` → "1.5 : 1", `ratioLabel(8.5, 11)` → "1 : 1.29".
- [ ] Implement; `pnpm test src/lib/laser` passes.

### Task 2: Dialog (`src/components/laser/size-guide-dialog.tsx`)

- [ ] `SizeGuideDialog({ open, onOpenChange, formats, format, ratio })`: three sections per spec; rows `data-testid="guide-row-<id>"`; the matching row (`matchesRatio`) shows "✓ Tu diseño"; shape drawings are small aspect-ratio boxes.
- [ ] Designer: `const [guideOpen, setGuideOpen] = useState(false)`; link "Guía de tamaños" after the template line (`data-testid="size-guide-link"`), and "¿Cómo ajusto mi diseño?" inside `FitChoice` (`data-testid="fit-help-link"`, new `onHelp` prop).

### Task 3: Measurements (`label-preview.tsx`, designer)

- [ ] `Dimension({ x1, y1, x2, y2, label, side, fontSize, tone })` SVG: line with end ticks, label beside it (vertical lines rotate the text).
- [ ] `SheetArt` `measures` prop: viewBox padded (top 1.0, right 0.8, left 0.8, bottom 0.3 in); sheet drawn as a rect (paper fill, border) when on; sheet width on top (y = −0.75) and height on the right; for `perSheet > 1`, first label outlined in brand with its width at y = −0.3 and height at x = −0.3. `FittedSheet` uses the padded aspect ratio. `data-testid="measures"` group.
- [ ] `MeasuredLabel({ asset, format, fit, measures, className })`: SVG of one label (image with `preserveAspectRatio` by fit, clipped to the rounded label) plus width on top and height on the right when `measures`; fitted in its box like `FittedLabel`.
- [ ] Designer: `const [measures, setMeasures] = useState(true)`; "Medidas" toggle button (top-right, `aria-pressed`); pass `measures` to `FittedSheet` / `MeasuredLabel`.

### Task 4: E2E and docs

- [ ] `e2e/laser.spec.ts`: dialog test and measures test per spec.
- [ ] CLAUDE.md: one sentence on the guide dialog and "Medidas".
- [ ] Full check; leave uncommitted.
