# Laser Labels Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the provisional laser formats with the owner's 5 best sellers and real prices, sell blank sheets in packs of 250 at live prices, and ship the custom laser label designer (`/etiquetas-laser`) with proportion guidance, its own cart kind, and edit/reorder support.

**Architecture:** Pure modules hold the data and rules (`src/lib/laser/formats.ts`, `src/lib/laser/pricing.ts`, `src/lib/laser/fit.ts`, `src/lib/pricing/list-price.ts`). A new cart kind `laser-label` plugs into the existing kind registry, so cart, checkout, orders, emails, admin, "Mis pedidos" and "Pedir de nuevo" work unchanged. The designer is a client component tree under `src/components/laser/` that reuses the existing design upload pipeline.

**Tech Stack:** Next.js 16 App Router, React 19, zod, Tailwind tokens, shadcn/base-ui, Vitest, Playwright, `next/og` `ImageResponse` (PNG templates).

**Spec:** `docs/superpowers/specs/2026-12-03-laser-labels-design.md`

## Global Constraints

- Formats (id = labels per sheet; model; W × H in; cols × rows): `1` 2537 8.5 × 11, 1 × 1 · `2` 2539 8.5 × 5.5, 1 × 2 · `30` 0530 2.625 × 1, 3 × 10 · `50` 5030 1.5 × 1, 5 × 10 · `80` 2538 1.75 × 0.5, 4 × 20. Order exactly `1, 2, 30, 50, 80`.
- List prices, USD per 1,000 labels (blank / bw / color): `1` 124.07 / 351.00 / 567.00 · `2` 62.04 / 175.67 / 283.63 · `30` 4.14 / 11.71 / 18.91 · `50` 2.48 / 7.03 / 11.35 · `80` 1.55 / 4.39 / 7.09.
- Sheet USD = list × perSheet / 1000. Sale = USD ÷ (1 − `AGENT_COMMISSION` 0.08) × mxnPerUsd × (1 + `FX_BUFFER` 0.02), + `IVA_RATE` 0.16; reuse the constants from `src/lib/configurator/pricing-config.ts` and round each money line to 2 decimals like `quoteOrder`.
- Blank sheets: "Paquete de 250 hojas". Printed minimum (provisional, `TODO(owner)`): min(ceil(1000 / perSheet), 100) sheets.
- Copy (Spanish, verbatim): badges "✓ Encaja mejor", "Quedan bordes", "Se recorta"; fit choices "Completo, con bordes" (`contain`, default) / "Llenar y recortar" (`cover`); "✓ Tu diseño tiene la proporción correcta"; "No podemos medir tu archivo; revisa que mida W × H in"; "Te entregamos N etiquetas en M hojas"; print "Blanco y negro" / "A color"; line title "Etiquetas láser personalizadas"; retired format "Este formato ya no está disponible".
- Match tolerance: a design matches a format when its aspect ratio is within 3% (|ln(design/label)| ≤ ln 1.03).
- Colors only from theme tokens; no new dependencies; phone width 390 px must not scroll sideways.
- Stage explicit paths only; never `git add -A`; never print `.env.local`; don't start/stop/restart the dev server on :3000 (Playwright reuses it; `pnpm build` writing `.next` while it runs is accepted).
- Before a task is done: `pnpm test`, `npx tsc --noEmit`, `pnpm lint`, `pnpm format:check`, `pnpm build`; UI tasks also run the e2e specs they touch.
- Commit messages end with `Co-Authored-By:` naming the model that actually wrote the commit.

## File Structure

| File | Responsibility |
| --- | --- |
| `src/lib/laser/formats.ts` (+test) | the 5 formats, `LaserFormatId`, geometry helpers |
| `src/lib/pricing/list-price.ts` (+test) | USD list price → MXN sale price (commission, FX buffer, IVA) |
| `src/lib/laser/pricing.ts` (+test) | list prices, sheet price, blank pack, printed quote, minimum |
| `src/lib/catalog/products.ts` (+test) | `Variant.priceUsd`, laser sheet packs, `variantPriceMxn`, `fromPrice(product, mxnPerUsd)` |
| `src/lib/cart/kinds/catalog.ts` | live price via `ctx` |
| `src/components/catalog/*`, `src/app/tienda`, `src/app/page.tsx` | show live prices |
| `src/lib/laser/fit.ts` (+test) | ratios, best match, badges, sentences |
| `src/lib/cart/kinds/laser-label.ts` (+test) | the `laser-label` cart kind |
| `src/lib/cart/types.ts`, `src/lib/cart/kinds/index.ts`, `src/lib/cart/kinds/digital-label.ts` | registry, shared design-ref helpers |
| `src/lib/orders/build.ts`, `src/lib/orders/reorder.ts`, `src/lib/orders/reorder-actions.ts` | kind-generic design and reorder handling |
| `src/components/cart/cart-view.tsx` | "Editar" path per kind |
| `src/lib/laser/template.ts` (+test), `src/app/api/laser/plantilla/[formato]/route.tsx` | template PDF/PNG |
| `src/lib/design-files/fetch-design.ts` | client: fetch a stored design file → `{ file, asset }` |
| `src/components/laser/*` | designer UI |
| `src/app/etiquetas-laser/page.tsx` | designer page |
| `e2e/laser.spec.ts`, `e2e/site.spec.ts`, `e2e/cart.spec.ts`, `e2e/home.spec.ts` | tests |
| `src/lib/site.ts`, `CLAUDE.md` | copy and docs |

---

### Task 1: The five laser formats

**Files:**
- Modify: `src/lib/laser/formats.ts`, `src/lib/laser/formats.test.ts`
- Modify (ids only): `src/app/page.tsx` (`findLaserFormat("20")` → `"30"`), `src/components/catalog/shop-card.tsx` (the `"20"` variant → `"30"`), `src/lib/catalog/products.test.ts` (laser sheet expectations), `e2e/site.spec.ts` (laser sheet tests)

**Interfaces:**
- Produces: `type LaserFormatId = "1" | "2" | "30" | "50" | "80"`; `LASER_FORMATS` in that order; `LASER_FORMAT_IDS: readonly LaserFormatId[]`; existing `LaserFormat` fields, `findLaserFormat`, `labelRects`, `formatInches`, `LETTER_IN` unchanged.

- [ ] **Step 1: Update the tests first.** In `formats.test.ts`, change the order test to:

```ts
  it("lists the owner's five formats in order", () => {
    expect(LASER_FORMATS.map((f) => f.id)).toEqual(["1", "2", "30", "50", "80"]);
    expect(LASER_FORMAT_IDS).toEqual(["1", "2", "30", "50", "80"]);
  });
```

and the models test to expect `["2537", "2539", "0530", "5030", "2538"]`; replace any `findLaserFormat("20")` / `"84"` / `"14"` in tests with ids from the new set (e.g. `"30"`). Keep the "fits on Letter", "never overlap" and grid tests (they run for every format). Add:

```ts
  it("has the owner's label sizes", () => {
    expect(
      LASER_FORMATS.map((f) => [f.id, f.labelWidthIn, f.labelHeightIn]),
    ).toEqual([
      ["1", 8.5, 11],
      ["2", 8.5, 5.5],
      ["30", 2.625, 1],
      ["50", 1.5, 1],
      ["80", 1.75, 0.5],
    ]);
  });
```

Run `pnpm test src/lib/laser` → FAIL.

- [ ] **Step 2: Replace the data in `formats.ts`.** `LaserFormatId = "1" | "2" | "30" | "50" | "80"`, export `LASER_FORMAT_IDS = ["1", "2", "30", "50", "80"] as const satisfies readonly LaserFormatId[]`, and `LASER_FORMATS`:

```ts
// The owner's best-selling adhesive laser formats (2026 price lists, Grupo
// Empresarial CT). TODO(owner): sheet margins and gaps are not in the lists;
// 30 and 80 use the matching Avery layouts (5160, 5167), 1 and 2 have none,
// 50 is centered with no gap.
export const LASER_FORMATS: readonly LaserFormat[] = [
  { id: "1", model: "2537", perSheet: 1, cols: 1, rows: 1, labelWidthIn: 8.5, labelHeightIn: 11, marginTopIn: 0, marginLeftIn: 0, gapXIn: 0, gapYIn: 0, cornerRadiusIn: 0 },
  { id: "2", model: "2539", perSheet: 2, cols: 1, rows: 2, labelWidthIn: 8.5, labelHeightIn: 5.5, marginTopIn: 0, marginLeftIn: 0, gapXIn: 0, gapYIn: 0, cornerRadiusIn: 0 },
  { id: "30", model: "0530", perSheet: 30, cols: 3, rows: 10, labelWidthIn: 2.625, labelHeightIn: 1, marginTopIn: 0.5, marginLeftIn: 0.1875, gapXIn: 0.125, gapYIn: 0, cornerRadiusIn: 0.0625, reference: "Avery 5160" },
  { id: "50", model: "5030", perSheet: 50, cols: 5, rows: 10, labelWidthIn: 1.5, labelHeightIn: 1, marginTopIn: 0.5, marginLeftIn: 0.5, gapXIn: 0, gapYIn: 0, cornerRadiusIn: 0 },
  { id: "80", model: "2538", perSheet: 80, cols: 4, rows: 20, labelWidthIn: 1.75, labelHeightIn: 0.5, marginTopIn: 0.5, marginLeftIn: 0.28125, gapXIn: 0.3125, gapYIn: 0, cornerRadiusIn: 0.0625, reference: "Avery 5167" },
];
```

(prettier will format it). Update the file's header comment (no longer the Dec-1 models).

- [ ] **Step 3: Fix every other use of old ids.** `grep -rn 'findLaserFormat("\|formato=\|laserFormatId\|"84 por hoja"\|por hoja' src e2e` and update: homepage art `"30"`, `ShopCard` sheet variant `"30"`, `products.test.ts` laser sheet ids `["1","2","30","50","80"]` and spec text (e.g. `findVariant(sheets, "30").specs[0]` is `"30 etiquetas de 2 5/8 × 1 in"`), and in `e2e/site.spec.ts`: the default `/hojas-laser` count is now `1` (first format), the chip test clicks `"80 por hoja"` → URL `?formato=80` → 80 labels and specs `"80 etiquetas de 1 3/4 × 1/2 in"`, the URL test uses `?formato=30` → 30 labels and `?formato=999` → 1. The `/etiquetas-laser` "previews all six formats" test: change it to five (it is rewritten in Task 8 anyway).

- [ ] **Step 4: Verify** — `pnpm test && npx tsc --noEmit && pnpm lint && pnpm format:check && pnpm build`, then `pnpm test:e2e e2e/site.spec.ts e2e/cart.spec.ts e2e/home.spec.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/laser/formats.ts src/lib/laser/formats.test.ts src/app/page.tsx src/components/catalog/shop-card.tsx src/lib/catalog/products.test.ts e2e/site.spec.ts
git commit -m "Use the owner's five laser formats"
```

---

### Task 2: List prices → sale prices, and laser pricing

**Files:**
- Create: `src/lib/pricing/list-price.ts`, `src/lib/pricing/list-price.test.ts`
- Create: `src/lib/laser/pricing.ts`, `src/lib/laser/pricing.test.ts`

**Interfaces:**
- Consumes: `LaserFormatId`, `findLaserFormat`, `LASER_FORMATS` (Task 1); `AGENT_COMMISSION`, `FX_BUFFER`, `IVA_RATE` from `@/lib/configurator/pricing-config`.
- Produces:
  - `round2(n: number): number`
  - `saleUsd(listUsd: number): number` — `listUsd / (1 - AGENT_COMMISSION)`
  - `listPriceMxn(listUsd: number, mxnPerUsd: number): number` — sale USD × rate × (1+FX_BUFFER) × (1+IVA_RATE), rounded to 2 decimals (IVA included)
  - `type LaserPrint = "bw" | "color"`; `LASER_LIST_USD_PER_1000: Record<LaserFormatId, { blank: number; bw: number; color: number }>`
  - `BLANK_PACK_SHEETS = 250`; `blankPackListUsd(id): number` (list USD for 250 sheets, before commission)
  - `PRINTED_MIN_LABELS = 1000`, `PRINTED_MIN_SHEETS_CAP = 100`, `minPrintedSheets(id): number`
  - `sheetListUsd(id, kind: "blank" | LaserPrint): number`
  - `interface LaserQuote { formatId; print; perSheet; sheets; labelsDelivered; minimumSheets; subtotal; iva; total; unitPrice; sheetPriceMxn }`
  - `quoteLaserLabels(input: { formatId: LaserFormatId; print: LaserPrint; labels: number }, mxnPerUsd: number): LaserQuote`

- [ ] **Step 1: Failing tests.**

`src/lib/pricing/list-price.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { listPriceMxn, round2, saleUsd } from "./list-price";

describe("list prices", () => {
  it("adds the 8% agent commission as a share of the price", () => {
    expect(saleUsd(92)).toBeCloseTo(100, 10);
  });
  it("converts with the FX buffer and adds IVA", () => {
    // 92 → 100 USD → × 20 × 1.02 = 2040 MXN → × 1.16 = 2366.40
    expect(listPriceMxn(92, 20)).toBe(2366.4);
  });
  it("rounds to centavos", () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(2.344)).toBe(2.34);
  });
});
```

`src/lib/laser/pricing.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { LASER_FORMATS } from "./formats";
import {
  BLANK_PACK_SHEETS,
  LASER_LIST_USD_PER_1000,
  blankPackListUsd,
  minPrintedSheets,
  quoteLaserLabels,
  sheetListUsd,
} from "./pricing";

describe("laser list prices", () => {
  it("has the owner's three lists for every format", () => {
    expect(LASER_LIST_USD_PER_1000).toEqual({
      "1": { blank: 124.07, bw: 351, color: 567 },
      "2": { blank: 62.04, bw: 175.67, color: 283.63 },
      "30": { blank: 4.14, bw: 11.71, color: 18.91 },
      "50": { blank: 2.48, bw: 7.03, color: 11.35 },
      "80": { blank: 1.55, bw: 4.39, color: 7.09 },
    });
  });
  it("works out to about the same price per sheet for every format", () => {
    for (const f of LASER_FORMATS) {
      expect(sheetListUsd(f.id, "blank")).toBeCloseTo(0.124, 3);
      expect(sheetListUsd(f.id, "bw")).toBeCloseTo(0.351, 3);
      expect(sheetListUsd(f.id, "color")).toBeCloseTo(0.567, 3);
    }
  });
  it("sells blank sheets in packs of 250", () => {
    expect(BLANK_PACK_SHEETS).toBe(250);
    expect(blankPackListUsd("1")).toBeCloseTo(31.0175, 6);
  });
});

describe("printed minimum (provisional)", () => {
  it("is 1,000 labels, capped at 100 sheets", () => {
    expect(minPrintedSheets("80")).toBe(13);
    expect(minPrintedSheets("50")).toBe(20);
    expect(minPrintedSheets("30")).toBe(34);
    expect(minPrintedSheets("2")).toBe(100);
    expect(minPrintedSheets("1")).toBe(100);
  });
});

describe("quoteLaserLabels", () => {
  it("rounds up to whole sheets above the minimum", () => {
    const q = quoteLaserLabels({ formatId: "50", print: "bw", labels: 2010 }, 20);
    expect(q.sheets).toBe(41);
    expect(q.labelsDelivered).toBe(2050);
  });
  it("applies the minimum", () => {
    const q = quoteLaserLabels({ formatId: "80", print: "color", labels: 10 }, 20);
    expect(q.sheets).toBe(13);
    expect(q.minimumSheets).toBe(13);
    expect(q.labelsDelivered).toBe(1040);
  });
  it("prices like the digital labels: commission, buffer, IVA, rounded lines", () => {
    const q = quoteLaserLabels({ formatId: "80", print: "bw", labels: 1040 }, 20);
    const sheetUsd = (4.39 * 80) / 1000;
    const subtotal = Math.round((sheetUsd / 0.92) * 13 * 20 * 1.02 * 100) / 100;
    expect(q.subtotal).toBe(subtotal);
    expect(q.iva).toBe(Math.round(subtotal * 0.16 * 100) / 100);
    expect(q.total).toBe(Math.round((q.subtotal + q.iva) * 100) / 100);
    expect(q.unitPrice).toBe(Math.round((q.total / 1040) * 100) / 100);
  });
  it("color costs more than black and white", () => {
    const bw = quoteLaserLabels({ formatId: "30", print: "bw", labels: 3000 }, 20);
    const color = quoteLaserLabels({ formatId: "30", print: "color", labels: 3000 }, 20);
    expect(color.total).toBeGreaterThan(bw.total);
    expect(bw.sheetPriceMxn).toBeGreaterThan(8);
  });
});
```

Run → FAIL.

- [ ] **Step 2: `src/lib/pricing/list-price.ts`:**

```ts
// From a USD list price to the MXN price a customer pays: the agent
// commission (as a share of the price, like the digital labels), the live
// exchange rate with its safety buffer, and IVA. Pure.
import {
  AGENT_COMMISSION,
  FX_BUFFER,
  IVA_RATE,
} from "@/lib/configurator/pricing-config";

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** List USD → sale USD (before IVA), including the agent commission. */
export function saleUsd(listUsd: number): number {
  return listUsd / (1 - AGENT_COMMISSION);
}

/** List USD → MXN with IVA, rounded to centavos. */
export function listPriceMxn(listUsd: number, mxnPerUsd: number): number {
  return round2(
    saleUsd(listUsd) * mxnPerUsd * (1 + FX_BUFFER) * (1 + IVA_RATE),
  );
}
```

- [ ] **Step 3: `src/lib/laser/pricing.ts`:**

```ts
// Laser label prices from the owner's 2026 lists (USD per 1,000 labels,
// before IVA): blank sheets and printed labels in black and white or color.
import { FX_BUFFER, IVA_RATE } from "@/lib/configurator/pricing-config";
import { listPriceMxn, round2, saleUsd } from "@/lib/pricing/list-price";
import { findLaserFormat, type LaserFormatId } from "./formats";

export type LaserPrint = "bw" | "color";

export const LASER_LIST_USD_PER_1000: Record<
  LaserFormatId,
  { blank: number; bw: number; color: number }
> = {
  "1": { blank: 124.07, bw: 351, color: 567 },
  "2": { blank: 62.04, bw: 175.67, color: 283.63 },
  "30": { blank: 4.14, bw: 11.71, color: 18.91 },
  "50": { blank: 2.48, bw: 7.03, color: 11.35 },
  "80": { blank: 1.55, bw: 4.39, color: 7.09 },
};

/** Blank sheets are sold in packs (the owner's minimum order). */
export const BLANK_PACK_SHEETS = 250;

// TODO(owner): the lists say "Pedido mínimo 1 millar" for printed labels;
// capped at 100 sheets until the owner confirms what it means for carta and
// media carta (1 and 2 per sheet).
export const PRINTED_MIN_LABELS = 1000;
export const PRINTED_MIN_SHEETS_CAP = 100;

function format(id: LaserFormatId) {
  const found = findLaserFormat(id);
  if (!found) throw new Error(`Unknown laser format: ${id}`);
  return found;
}

/** List USD for one sheet. */
export function sheetListUsd(
  id: LaserFormatId,
  kind: "blank" | LaserPrint,
): number {
  return (LASER_LIST_USD_PER_1000[id][kind] * format(id).perSheet) / 1000;
}

/** List USD for a pack of blank sheets (before commission, FX and IVA). */
export function blankPackListUsd(id: LaserFormatId): number {
  return sheetListUsd(id, "blank") * BLANK_PACK_SHEETS;
}

export function minPrintedSheets(id: LaserFormatId): number {
  return Math.min(
    Math.ceil(PRINTED_MIN_LABELS / format(id).perSheet),
    PRINTED_MIN_SHEETS_CAP,
  );
}

export interface LaserQuote {
  formatId: LaserFormatId;
  print: LaserPrint;
  perSheet: number;
  sheets: number;
  labelsDelivered: number;
  minimumSheets: number;
  subtotal: number;
  iva: number;
  total: number;
  unitPrice: number;
  /** One printed sheet, MXN with IVA (for the print choice). */
  sheetPriceMxn: number;
}

export function quoteLaserLabels(
  input: { formatId: LaserFormatId; print: LaserPrint; labels: number },
  mxnPerUsd: number,
): LaserQuote {
  const { perSheet } = format(input.formatId);
  const minimumSheets = minPrintedSheets(input.formatId);
  const sheets = Math.max(
    minimumSheets,
    Math.ceil(Math.max(0, input.labels) / perSheet),
  );
  const labelsDelivered = sheets * perSheet;
  const sheetUsd = sheetListUsd(input.formatId, input.print);
  const rate = mxnPerUsd * (1 + FX_BUFFER);
  const subtotal = round2(saleUsd(sheetUsd) * sheets * rate);
  const iva = round2(subtotal * IVA_RATE);
  const total = round2(subtotal + iva);
  return {
    formatId: input.formatId,
    print: input.print,
    perSheet,
    sheets,
    labelsDelivered,
    minimumSheets,
    subtotal,
    iva,
    total,
    unitPrice: round2(total / labelsDelivered),
    sheetPriceMxn: listPriceMxn(sheetUsd, mxnPerUsd),
  };
}
```

- [ ] **Step 4: Verify** — `pnpm test src/lib/pricing src/lib/laser` → PASS; then the full gate.

- [ ] **Step 5: Commit**

```bash
git add src/lib/pricing/list-price.ts src/lib/pricing/list-price.test.ts src/lib/laser/pricing.ts src/lib/laser/pricing.test.ts
git commit -m "Add laser list prices and the sale price rules"
```

---

### Task 3: Blank sheets at live prices (Tienda)

**Files:**
- Modify: `src/lib/catalog/products.ts`, `src/lib/catalog/products.test.ts`
- Modify: `src/lib/cart/kinds/catalog.ts`
- Modify: `src/components/catalog/product-route.tsx`, `src/components/catalog/product-page.tsx`, `src/components/catalog/shop-card.tsx`, `src/app/tienda/page.tsx`, `src/app/page.tsx`
- Modify: `e2e/site.spec.ts`

**Interfaces:**
- Consumes: `blankPackListUsd`, `BLANK_PACK_SHEETS` (Task 2), `listPriceMxn` (Task 2), `getUsdMxnRate` (`@/lib/fx/banxico`, returns `{ mxnPerUsd, … }`).
- Produces: `Variant.priceUsd?: number` (list USD per selling unit, before commission/FX/IVA); `variantPriceMxn(variant: Variant, mxnPerUsd: number): number | null`; `fromPrice(product: Product, mxnPerUsd: number): number | null` (signature change); `ShopCard` gets a required `mxnPerUsd: number` prop; `ProductPage` gets `mxnPerUsd: number`.

- [ ] **Step 1: Failing tests** in `products.test.ts`:

```ts
  it("sells blank laser sheets in packs of 250 at a USD list price", () => {
    const sheets = getProduct("hojas-laser");
    for (const v of sheets.variants) {
      expect(v.sellingUnit).toBe("Paquete de 250 hojas");
      expect(v.priceMxn).toBeNull();
      expect(v.priceUsd).toBeCloseTo(blankPackListUsd(v.laserFormatId!), 10);
    }
  });

  it("prices USD variants at the live rate, fixed MXN variants as is", () => {
    const pack = findVariant(getProduct("hojas-laser"), "1");
    expect(variantPriceMxn(pack, 20)).toBe(listPriceMxn(pack.priceUsd!, 20));
    const printer = findVariant(getProduct("impresoras"), "compacta");
    expect(variantPriceMxn(printer, 20)).toBeNull();
    expect(fromPrice(getProduct("hojas-laser"), 20)).toBe(
      Math.min(
        ...getProduct("hojas-laser").variants.map((v) =>
          variantPriceMxn(v, 20)!,
        ),
      ),
    );
  });
```

Update the existing "starts with every price unknown" test so it only covers products other than `hojas-laser`, and update the old "paquete de 100 hojas" expectation. Run → FAIL.

- [ ] **Step 2: Catalog.** In `products.ts`: add to `Variant`:

```ts
  /** List USD per selling unit, before commission, FX and IVA (priced live). */
  priceUsd?: number;
```

make `laserSheetVariants` use `sellingUnit: "Paquete de 250 hojas"`, `priceMxn: null`, `priceUsd: blankPackListUsd(f.id)`; update the sheet product's highlights ("Paquetes de 250 hojas"; "Cinco formatos, de 1 a 80 etiquetas por hoja"; drop the Avery line if no format claims it, keep "Algunos formatos equivalentes a plantillas Avery" since 30 and 80 are). Add:

```ts
/** A variant's price in MXN with IVA at this exchange rate; null = "Precio por confirmar". */
export function variantPriceMxn(
  variant: Variant,
  mxnPerUsd: number,
): number | null {
  if (variant.priceMxn !== null) return variant.priceMxn;
  return variant.priceUsd !== undefined
    ? listPriceMxn(variant.priceUsd, mxnPerUsd)
    : null;
}
```

and change `fromPrice(product, mxnPerUsd)` to use `variantPriceMxn`.

- [ ] **Step 3: Cart kind.** In `src/lib/cart/kinds/catalog.ts`:

```ts
  price(config, ctx) {
    const found = find(config);
    return found ? variantPriceMxn(found.variant, ctx.mxnPerUsd) : null;
  },
```

- [ ] **Step 4: Pages show live prices.**
  - `ProductRoute`: `const fx = await getUsdMxnRate();` and pass `mxnPerUsd={fx.mxnPerUsd}`; product pages must then render per request — add `export const dynamic = "force-dynamic";` to each product route page that uses `ProductRoute` (`hojas-laser`, `rollos-termicos`, `ribbons`, `impresoras`, `software`), the same as `/etiquetas-digitales`.
  - `ProductPage`: price = `variantPriceMxn(variant, mxnPerUsd)`; render with `formatPrice(price)` and " · IVA incluido" when not null; under it, for variants with `priceUsd`, a muted line "Precio según el tipo de cambio del día".
  - `ShopCard({ product, compact, mxnPerUsd })`: `fromPrice(product, mxnPerUsd)`.
  - `/tienda` and `/` (homepage): `const fx = await getUsdMxnRate();` (make both `async` and `export const dynamic = "force-dynamic"`) and pass `mxnPerUsd` to every `ShopCard`.

- [ ] **Step 5: e2e.** In `e2e/site.spec.ts`, take `/hojas-laser` out of the "price placeholder" loop and add:

```ts
test("laser sheets: packs of 250 at a real price", async ({ page }) => {
  await page.goto("/hojas-laser");
  await expect(page.getByTestId("product-price")).toHaveText(/^\$[\d,]+\.\d{2}/);
  await expect(page.getByTestId("product-price")).toContainText("IVA incluido");
  await expect(page.getByTestId("variant-specs")).toContainText(
    "Paquete de 250 hojas",
  );
});
```

(If `variant-specs` doesn't include the selling unit, assert it wherever the page renders `sellingUnit`.) Fix any cart e2e that asserted "Precio por confirmar" on a laser sheet line.

- [ ] **Step 6: Verify** — full gate, then `pnpm test:e2e e2e/site.spec.ts e2e/cart.spec.ts e2e/home.spec.ts` → PASS.

- [ ] **Step 7: Commit**

```bash
git add src/lib/catalog/products.ts src/lib/catalog/products.test.ts src/lib/cart/kinds/catalog.ts src/components/catalog src/app/tienda/page.tsx src/app/page.tsx src/app/hojas-laser src/app/rollos-termicos src/app/ribbons src/app/impresoras src/app/software e2e/site.spec.ts e2e/cart.spec.ts
git commit -m "Sell blank laser sheets in packs of 250 at live prices"
```

---

### Task 4: Proportion logic

**Files:**
- Create: `src/lib/laser/fit.ts`, `src/lib/laser/fit.test.ts`

**Interfaces:**
- Consumes: `LaserFormat`, `LASER_FORMATS` (Task 1), `formatInches`.
- Produces:
  - `type FitMode = "contain" | "cover"`
  - `MATCH_TOLERANCE = Math.log(1.03)`
  - `ratioMismatch(designRatio: number, labelRatio: number): number` (|ln d/l|)
  - `matchesRatio(designRatio, labelRatio): boolean`
  - `formatRatio(widthIn: number, heightIn: number): string` — "1 : 1", "3 : 2", "7 : 2", "2.63 : 1", "0.77 : 1"
  - `bestFormatId(designRatio: number, formats?: readonly LaserFormat[]): LaserFormatId`
  - `type FitBadge = "best" | "bordes" | "recorte"`; `fitBadge(designRatio, format, fit, bestId): FitBadge | null` (null when the design matches but isn't best)
  - `FIT_BADGE_TEXT: Record<FitBadge, string>` = "✓ Encaja mejor" / "Quedan bordes" / "Se recorta"
  - `fitSentence(designRatio: number, format: LaserFormat, fit: FitMode): string`
  - `designRatioOf(asset: DesignAsset): number | null` (image width/height; null for placeholders)

- [ ] **Step 1: Failing tests** `src/lib/laser/fit.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { findLaserFormat } from "./formats";
import {
  FIT_BADGE_TEXT,
  bestFormatId,
  designRatioOf,
  fitBadge,
  fitSentence,
  formatRatio,
  matchesRatio,
} from "./fit";

const f = (id: string) => findLaserFormat(id)!;

describe("formatRatio", () => {
  it("uses small whole numbers when they are exact", () => {
    expect(formatRatio(2, 2)).toBe("1 : 1");
    expect(formatRatio(1.5, 1)).toBe("3 : 2");
  });
  it("falls back to a decimal against 1", () => {
    expect(formatRatio(2.625, 1)).toBe("2.63 : 1");
    expect(formatRatio(1.75, 0.5)).toBe("7 : 2");
    expect(formatRatio(8.5, 11)).toBe("0.77 : 1");
  });
});

describe("matching", () => {
  it("allows 3% of difference", () => {
    expect(matchesRatio(1.5 * 1.029, 1.5)).toBe(true);
    expect(matchesRatio(1.5 * 1.05, 1.5)).toBe(false);
  });
  it("picks the closest format for square, wide and tall designs", () => {
    expect(bestFormatId(1)).toBe("1");
    expect(bestFormatId(1.5)).toBe("50");
    expect(bestFormatId(2.6)).toBe("30");
    expect(bestFormatId(4)).toBe("80");
    expect(bestFormatId(0.7)).toBe("1");
  });
});

describe("badges", () => {
  it("marks the best match, then what happens on the others", () => {
    expect(fitBadge(1.5, f("50"), "contain", "50")).toBe("best");
    expect(fitBadge(1.5, f("30"), "contain", "50")).toBe("bordes");
    expect(fitBadge(1.5, f("30"), "cover", "50")).toBe("recorte");
    expect(FIT_BADGE_TEXT.best).toBe("✓ Encaja mejor");
  });
});

describe("fitSentence", () => {
  it("says when the proportion is right", () => {
    expect(fitSentence(1.5, f("50"), "contain")).toBe(
      "✓ Tu diseño tiene la proporción correcta.",
    );
  });
  it("explains borders and cropping in plain words", () => {
    expect(fitSentence(1, f("30"), "contain")).toBe(
      "Tu archivo es cuadrado: quedarán bordes a los lados.",
    );
    expect(fitSentence(1, f("30"), "cover")).toBe(
      "Tu archivo es cuadrado: se recortará arriba y abajo.",
    );
    expect(fitSentence(4, f("50"), "contain")).toBe(
      "Tu diseño es más ancho que la etiqueta: quedarán bordes arriba y abajo.",
    );
    expect(fitSentence(4, f("50"), "cover")).toBe(
      "Tu diseño es más ancho que la etiqueta: se recortarán los lados.",
    );
    expect(fitSentence(0.5, f("50"), "contain")).toBe(
      "Tu diseño es más alto que la etiqueta: quedarán bordes a los lados.",
    );
  });
});

describe("designRatioOf", () => {
  it("measures images and gives up on placeholders", () => {
    expect(
      designRatioOf({ kind: "image", fileName: "a.png", format: "png", src: "x", widthPx: 300, heightPx: 200 }),
    ).toBe(1.5);
    expect(
      designRatioOf({ kind: "placeholder", fileName: "a.cdr", format: "cdr", reason: "cdr" }),
    ).toBeNull();
  });
});
```

Run → FAIL.

- [ ] **Step 2: `src/lib/laser/fit.ts`:**

```ts
// How an uploaded design relates to a laser label's shape: proportions,
// the best-matching format, and plain-language messages. Pure.
import type { DesignAsset } from "@/lib/design-file/types";
import {
  LASER_FORMATS,
  type LaserFormat,
  type LaserFormatId,
} from "./formats";

export type FitMode = "contain" | "cover";

/** A design "fits" a label within 3% of its aspect ratio. */
export const MATCH_TOLERANCE = Math.log(1.03);

export function ratioMismatch(designRatio: number, labelRatio: number) {
  return Math.abs(Math.log(designRatio / labelRatio));
}

export function matchesRatio(designRatio: number, labelRatio: number) {
  return ratioMismatch(designRatio, labelRatio) <= MATCH_TOLERANCE + 1e-12;
}

const labelRatio = (f: LaserFormat) => f.labelWidthIn / f.labelHeightIn;

/** "3 : 2" when small whole numbers are exact, else "2.63 : 1". */
export function formatRatio(widthIn: number, heightIn: number): string {
  const r = widthIn / heightIn;
  for (let b = 1; b <= 4; b++) {
    const a = r * b;
    if (Math.abs(a - Math.round(a)) < 1e-9 && Math.round(a) <= 12) {
      return `${Math.round(a)} : ${b}`;
    }
  }
  return `${Number(r.toFixed(2))} : 1`;
}

export function bestFormatId(
  designRatio: number,
  formats: readonly LaserFormat[] = LASER_FORMATS,
): LaserFormatId {
  let best = formats[0];
  for (const f of formats) {
    if (
      ratioMismatch(designRatio, labelRatio(f)) <
      ratioMismatch(designRatio, labelRatio(best)) - 1e-12
    ) {
      best = f;
    }
  }
  return best.id;
}

export type FitBadge = "best" | "bordes" | "recorte";

export const FIT_BADGE_TEXT: Record<FitBadge, string> = {
  best: "✓ Encaja mejor",
  bordes: "Quedan bordes",
  recorte: "Se recorta",
};

export function fitBadge(
  designRatio: number,
  format: LaserFormat,
  fit: FitMode,
  bestId: LaserFormatId,
): FitBadge | null {
  if (format.id === bestId) return "best";
  if (matchesRatio(designRatio, labelRatio(format))) return null;
  return fit === "contain" ? "bordes" : "recorte";
}

export function fitSentence(
  designRatio: number,
  format: LaserFormat,
  fit: FitMode,
): string {
  const label = labelRatio(format);
  if (matchesRatio(designRatio, label)) {
    return "✓ Tu diseño tiene la proporción correcta.";
  }
  const wider = designRatio > label;
  const subject = matchesRatio(designRatio, 1)
    ? "Tu archivo es cuadrado"
    : wider
      ? "Tu diseño es más ancho que la etiqueta"
      : "Tu diseño es más alto que la etiqueta";
  const effect =
    fit === "contain"
      ? wider
        ? "quedarán bordes arriba y abajo"
        : "quedarán bordes a los lados"
      : wider
        ? "se recortarán los lados"
        : "se recortará arriba y abajo";
  return `${subject}: ${effect}.`;
}

/** Width ÷ height of a loaded design; null when it can't be measured. */
export function designRatioOf(asset: DesignAsset): number | null {
  if (asset.kind !== "image" || asset.heightPx <= 0) return null;
  return asset.widthPx / asset.heightPx;
}
```

(Check the square case: a square design on label 30 (2.63) is taller than the label → contain "a los lados", cover "arriba y abajo" — matches the tests.)

- [ ] **Step 3: Verify** — `pnpm test src/lib/laser/fit.test.ts` → PASS; full gate.

- [ ] **Step 4: Commit**

```bash
git add src/lib/laser/fit.ts src/lib/laser/fit.test.ts
git commit -m "Add laser design proportion rules"
```

---

### Task 5: The `laser-label` cart kind and kind-generic orders

**Files:**
- Create: `src/lib/cart/kinds/laser-label.ts`, `src/lib/cart/kinds/laser-label.test.ts`
- Modify: `src/lib/cart/types.ts` (`ITEM_KINDS`), `src/lib/cart/kinds/index.ts` (`KINDS`), `src/lib/cart/kinds/digital-label.ts` (export `designFileRefSchema`; generalize `designFileIdOf`)
- Modify: `src/lib/orders/build.ts`, `src/lib/orders/reorder.ts` (+test), `src/lib/orders/reorder-actions.ts`, `src/components/configurator/use-edit-line.ts` (adapt to the new `getReorderLine` result), `src/components/cart/cart-view.tsx`

**Interfaces:**
- Consumes: Tasks 1, 2, 4.
- Produces:
  - `ITEM_KINDS = ["catalog", "digital-label", "laser-label"]`
  - `interface LaserLabelConfig { formatId: string; print: LaserPrint; fit: FitMode; labels: number; design: DesignFileRef }` (stored `formatId` is any string so retired formats still parse; `newSchema` requires a current id)
  - `laserLabelKind: KindModule<LaserLabelConfig>`
  - `designFileIdOf(item)` returns the design id for both `digital-label` and `laser-label`
  - `KIND_EDIT_PATH: Partial<Record<ItemKind, string>>` = `{ "digital-label": "/etiquetas-digitales", "laser-label": "/etiquetas-laser" }` (in `src/lib/cart/kinds/index.ts`)
  - `getReorderLine(orderId, position)` → `{ ok: true; orderLabel: string; kind: "digital-label" | "laser-label"; config: unknown } | { ok: false }` (config validated with that kind's `newSchema ?? schema`)
  - `reorderHref` sends `laser-label` lines to `/etiquetas-laser?pedido=<id>&linea=<n>` when the config passes the kind's `newSchema`

- [ ] **Step 1: Failing tests** `src/lib/cart/kinds/laser-label.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { parseItem, parseNewItem, priceItem, describeItem } from "./index";
import { quoteLaserLabels } from "@/lib/laser/pricing";

const design = {
  designFileId: "0b6f7c1e-0000-4000-8000-0000000000aa",
  fileName: "logo.pdf",
  format: "pdf",
} as const;
const config = { formatId: "50", print: "bw", fit: "contain", labels: 1000, design };

describe("laser-label kind", () => {
  it("accepts a current format with an uploaded design", () => {
    expect(parseNewItem({ kind: "laser-label", config, quantity: 1 })).not.toBeNull();
    expect(
      parseNewItem({ kind: "laser-label", config: { ...config, formatId: "84" }, quantity: 1 }),
    ).toBeNull();
  });

  it("prices like the laser quote", () => {
    const item = { kind: "laser-label" as const, config };
    expect(priceItem(item, { mxnPerUsd: 20 })).toBe(
      quoteLaserLabels({ formatId: "50", print: "bw", labels: 1000 }, 20).total,
    );
  });

  it("describes the line for the cart, emails and the panel", () => {
    const d = describeItem({ kind: "laser-label", config });
    expect(d.title).toBe("Etiquetas láser personalizadas");
    expect(d.details).toEqual([
      "1 1/2 × 1 in · 50 por hoja",
      "Blanco y negro · Completo, con bordes",
      "1,000 etiquetas (20 hojas)",
      "Archivo: logo.pdf",
    ]);
    expect(d.editable).toBe(true);
  });

  it("keeps a retired format in the cart, unpriced and explained", () => {
    const stored = parseItem({
      id: "l1",
      kind: "laser-label",
      config: { ...config, formatId: "84" },
      quantity: 1,
      addedAt: "2026-12-03T00:00:00Z",
    });
    expect(stored).not.toBeNull();
    expect(priceItem(stored!, { mxnPerUsd: 20 })).toBeNull();
    expect(describeItem(stored!).details).toContain(
      "Este formato ya no está disponible",
    );
    expect(describeItem(stored!).editable).toBe(false);
  });
});
```

Add to `src/lib/orders/reorder.test.ts`:

```ts
  it("reopens a laser label in the laser designer", () => {
    expect(
      reorderHref(orderId, {
        kind: "laser-label",
        config: {
          formatId: "30",
          print: "color",
          fit: "cover",
          labels: 1000,
          design: { designFileId: "0b6f7c1e-0000-4000-8000-0000000000ff", fileName: "a.pdf", format: "pdf" },
        },
        position: 1,
      }),
    ).toBe(`/etiquetas-laser?pedido=${orderId}&linea=1`);
  });
```

Run → FAIL.

- [ ] **Step 2: The kind** `src/lib/cart/kinds/laser-label.ts`:

```ts
import { z } from "zod";
import { MAX_LABELS } from "@/lib/configurator/options";
import { FIT_MODES_TEXT } from "@/lib/laser/fit-text";
import {
  LASER_FORMAT_IDS,
  findLaserFormat,
  formatInches,
  type LaserFormatId,
} from "@/lib/laser/formats";
import type { FitMode } from "@/lib/laser/fit";
import { quoteLaserLabels, type LaserPrint } from "@/lib/laser/pricing";
import type { KindModule, LineImage } from "../types";
import { designFileRefSchema, type DesignFileRef } from "./digital-label";

export interface LaserLabelConfig {
  /** Stored as any string so lines for retired formats still load. */
  formatId: string;
  print: LaserPrint;
  fit: FitMode;
  labels: number;
  design: DesignFileRef;
}

export const LASER_PRINT_TEXT: Record<LaserPrint, string> = {
  bw: "Blanco y negro",
  color: "A color",
};

const base = {
  print: z.enum(["bw", "color"] satisfies LaserPrint[]),
  fit: z.enum(["contain", "cover"] satisfies FitMode[]),
  labels: z.number().int().min(1).max(MAX_LABELS),
  design: designFileRefSchema,
};

const count = (n: number) => n.toLocaleString("es-MX");

/** A custom label printed on laser sheets, with its uploaded design. */
export const laserLabelKind: KindModule<LaserLabelConfig> = {
  schema: z.object({ ...base, formatId: z.string().min(1).max(8) }),
  newSchema: z.object({ ...base, formatId: z.enum(LASER_FORMAT_IDS) }),
  describe(config) {
    const format = findLaserFormat(config.formatId);
    const badge = config.design.format.toUpperCase();
    if (!format) {
      return {
        title: "Etiquetas láser personalizadas",
        image: { kind: "label-shape", shape: "rectangle", widthIn: 2, heightIn: 1, badge },
        details: ["Este formato ya no está disponible", `Archivo: ${config.design.fileName}`],
        editable: false,
      };
    }
    const quote = quoteLaserLabels(
      { formatId: format.id as LaserFormatId, print: config.print, labels: config.labels },
      1,
    );
    const image: LineImage = {
      kind: "label-art",
      designFileId: config.design.designFileId,
      shape: format.cornerRadiusIn > 0 ? "rounded" : "rectangle",
      material: "satin-gloss",
      widthIn: format.labelWidthIn,
      heightIn: format.labelHeightIn,
      marginIn: 0,
      badge,
    };
    return {
      title: "Etiquetas láser personalizadas",
      image,
      details: [
        `${formatInches(format.labelWidthIn)} × ${formatInches(format.labelHeightIn)} in · ${format.perSheet} por hoja`,
        `${LASER_PRINT_TEXT[config.print]} · ${FIT_MODES_TEXT[config.fit]}`,
        `${count(quote.labelsDelivered)} etiquetas (${count(quote.sheets)} hojas)`,
        `Archivo: ${config.design.fileName}`,
      ],
      editable: true,
    };
  },
  price(config, ctx) {
    const format = findLaserFormat(config.formatId);
    if (!format) return null;
    return quoteLaserLabels(
      { formatId: format.id, print: config.print, labels: config.labels },
      ctx.mxnPerUsd,
    ).total;
  },
  sameLine() {
    return false;
  },
};
```

Create `src/lib/laser/fit-text.ts`:

```ts
import type { FitMode } from "./fit";

export const FIT_MODES_TEXT: Record<FitMode, string> = {
  contain: "Completo, con bordes",
  cover: "Llenar y recortar",
};
```

(and export it from `fit.ts` too if convenient; tests import `FIT_MODES_TEXT` from `fit-text`). Note: `quoteLaserLabels` with rate `1` is only used for sheet counts in `describe`; that's intentional — counts don't depend on the rate.

- [ ] **Step 3: Registry and shared helpers.**
  - `types.ts`: `ITEM_KINDS = ["catalog", "digital-label", "laser-label"] as const`.
  - `index.ts`: add `"laser-label": laserLabelKind as KindModule<unknown>` and

```ts
/** Where "Editar" reopens a line, for kinds the designer can edit. */
export const KIND_EDIT_PATH: Partial<Record<ItemKind, string>> = {
  "digital-label": "/etiquetas-digitales",
  "laser-label": "/etiquetas-laser",
};
```

  - `digital-label.ts`: `export const designFileRefSchema` (it already exists, just export) and

```ts
const DESIGN_KINDS = new Set(["digital-label", "laser-label"]);

/** The design file a cart item uses, for server ownership checks. */
export function designFileIdOf(item: { kind: string; config: unknown }): string | null {
  if (!DESIGN_KINDS.has(item.kind)) return null;
  const design = (item.config as { design?: DesignRef }).design;
  return design && isDesignFileRef(design) ? design.designFileId : null;
}
```

  - `orders/build.ts`: replace `item.kind === "digital-label" && designFileId === null` with `(item.kind === "digital-label" || item.kind === "laser-label") && designFileId === null`.
  - `cart-view.tsx`: the "Editar" link uses `` `${KIND_EDIT_PATH[item.kind]}?editar=${item.id}` `` and only renders when `description.editable && KIND_EDIT_PATH[item.kind]`.
  - `orders/reorder.ts`: add before the catalog branch:

```ts
  if (kind === "laser-label") {
    const schema = KINDS[kind].newSchema ?? KINDS[kind].schema;
    if (!schema.safeParse(line.config).success) return null;
    const params = new URLSearchParams({ pedido: orderId, linea: String(line.position) });
    return `/etiquetas-laser?${params}`;
  }
```

  - `orders/reorder-actions.ts`: allow both `digital-label` and `laser-label`; validate with `KINDS[kind].newSchema ?? KINDS[kind].schema`; return `{ ok: true, orderLabel, kind, config }`.
  - `use-edit-line.ts`: when loading from an order, require `line.kind === "digital-label"` (else `missing`) and cast `line.config as DigitalLabelConfig`.

- [ ] **Step 4: Verify** — `pnpm test` → PASS (including the new tests and every existing kind/order test); full gate; `pnpm test:e2e e2e/cart.spec.ts e2e/design-editing.spec.ts e2e/account-orders.spec.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/cart/kinds/laser-label.ts src/lib/cart/kinds/laser-label.test.ts src/lib/laser/fit-text.ts src/lib/cart/types.ts src/lib/cart/kinds/index.ts src/lib/cart/kinds/digital-label.ts src/lib/orders/build.ts src/lib/orders/reorder.ts src/lib/orders/reorder.test.ts src/lib/orders/reorder-actions.ts src/components/configurator/use-edit-line.ts src/components/cart/cart-view.tsx
git commit -m "Add the laser-label cart kind and make orders kind-generic"
```

---

### Task 6: Design templates (PDF and PNG)

**Files:**
- Create: `src/lib/laser/template.ts`, `src/lib/laser/template.test.ts`
- Create: `src/app/api/laser/plantilla/[formato]/route.tsx`

**Interfaces:**
- Consumes: `findLaserFormat`, `formatInches`.
- Produces: `labelTemplatePdf(format: LaserFormat): string` (a valid one-page PDF, page = label size); `GET /api/laser/plantilla/<id>?tipo=pdf|png` → `application/pdf` (`Content-Disposition: attachment; filename="plantilla-<id>.pdf"`) or `image/png` at 300 DPI; unknown id → 404.

- [ ] **Step 1: Failing test** `src/lib/laser/template.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { findLaserFormat } from "./formats";
import { labelTemplatePdf } from "./template";

describe("labelTemplatePdf", () => {
  const pdf = labelTemplatePdf(findLaserFormat("50")!);

  it("is a one-page PDF the size of the label", () => {
    expect(pdf.startsWith("%PDF-1.4")).toBe(true);
    expect(pdf).toContain("/MediaBox [0 0 108 72]");
    expect(pdf.trimEnd().endsWith("%%EOF")).toBe(true);
  });

  it("has a cross-reference table that points at every object", () => {
    const xref = pdf.slice(pdf.indexOf("xref"));
    const offsets = [...xref.matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    expect(offsets).toHaveLength(5);
    offsets.forEach((offset, i) => {
      expect(pdf.slice(offset).startsWith(`${i + 1} 0 obj`)).toBe(true);
    });
  });

  it("uses only ASCII in the caption", () => {
    expect(/^[\x00-\x7f]*$/.test(pdf)).toBe(true);
  });
});
```

Run → FAIL.

- [ ] **Step 2: `src/lib/laser/template.ts`:**

```ts
// A printable template for one laser label: the label's edge and a dashed
// safe area 1/16 in inside it. A minimal hand-written PDF (no dependency).
import { formatInches, type LaserFormat } from "./formats";

const PT = 72;
const SAFE_IN = 1 / 16;
const num = (n: number) => String(Number(n.toFixed(2)));

export function labelTemplatePdf(format: LaserFormat): string {
  const w = format.labelWidthIn * PT;
  const h = format.labelHeightIn * PT;
  const s = SAFE_IN * PT;
  const caption = `EtiquetaYa - plantilla ${formatInches(format.labelWidthIn)} x ${formatInches(format.labelHeightIn)} in - area segura punteada`;
  const fontSize = Math.max(4, Math.min(8, h / 10));
  const content = [
    "0.6 0.6 0.6 RG 0.5 w",
    `0.25 0.25 ${num(w - 0.5)} ${num(h - 0.5)} re S`,
    "[3 3] 0 d 0.26 0.32 0.85 RG",
    `${num(s)} ${num(s)} ${num(w - 2 * s)} ${num(h - 2 * s)} re S`,
    "[] 0 d BT 0.45 0.47 0.55 rg",
    `/F1 ${num(fontSize)} Tf ${num(s + 2)} ${num(s + 2)} Td (${caption.replace(/[()\\]/g, "\\$&")}) Tj ET`,
  ].join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(w)} ${num(h)}] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>`,
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefAt = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) out += `${String(o).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`;
  return out;
}
```

- [ ] **Step 3: Route** `src/app/api/laser/plantilla/[formato]/route.tsx`:

```tsx
import { ImageResponse } from "next/og";
import { findLaserFormat, formatInches } from "@/lib/laser/formats";
import { labelTemplatePdf } from "@/lib/laser/template";

const DPI = 300;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ formato: string }> },
) {
  const { formato } = await params;
  const format = findLaserFormat(formato);
  if (!format) return new Response("Not found", { status: 404 });
  const type = new URL(request.url).searchParams.get("tipo");
  const name = `plantilla-${format.id}`;
  if (type !== "png") {
    return new Response(labelTemplatePdf(format), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${name}.pdf"`,
      },
    });
  }
  const width = Math.round(format.labelWidthIn * DPI);
  const height = Math.round(format.labelHeightIn * DPI);
  const safe = Math.round(DPI / 16);
  const response = new ImageResponse(
    (
      <div style={{ width, height, display: "flex", background: "#ffffff", border: "2px solid #9aa0ad", position: "relative" }}>
        <div style={{ position: "absolute", left: safe, top: safe, right: safe, bottom: safe, border: "3px dashed #4351d8", display: "flex", alignItems: "flex-end", padding: 8, color: "#6b7184", fontSize: Math.max(16, Math.min(48, height / 12)) }}>
          {`Plantilla ${formatInches(format.labelWidthIn)} × ${formatInches(format.labelHeightIn)} in · área segura punteada`}
        </div>
      </div>
    ),
    { width, height },
  );
  response.headers.set("Content-Disposition", `attachment; filename="${name}.png"`);
  return response;
}
```

(The hex colors here are for a downloadable file, not the UI, so the token rule does not apply.)

- [ ] **Step 4: Verify** — `pnpm test src/lib/laser/template.test.ts` → PASS; full gate; then with the dev server running: `curl -s -o /dev/null -w '%{http_code} %{content_type}\n' 'http://localhost:3000/api/laser/plantilla/50'` → `200 application/pdf`; `?tipo=png` → `200 image/png`; `/api/laser/plantilla/84` → `404`.

- [ ] **Step 5: Commit**

```bash
git add src/lib/laser/template.ts src/lib/laser/template.test.ts "src/app/api/laser/plantilla/[formato]/route.tsx"
git commit -m "Add downloadable laser label templates"
```

---

### Task 7: The laser designer page

**Files:**
- Create: `src/lib/design-files/fetch-design.ts`
- Create: `src/components/laser/laser-designer.tsx`, `src/components/laser/format-picker.tsx`, `src/components/laser/label-preview.tsx`, `src/components/laser/use-laser-source.ts`
- Rewrite: `src/app/etiquetas-laser/page.tsx`
- Modify: `src/components/configurator/use-edit-line.ts` (use `fetchDesignAsset`)

**Interfaces:**
- Consumes: Tasks 1–6; `useCart()` (`add`, `replace`, `items`, `status`), `uploadDesignFile(file, asset, onProgress)`, `checkFile`, `loadDesign`, `ACCEPT_ATTR`, `getReorderLine`, `AddFeedback`/`AddFeedbackState`, `StepCard`, `CART_MESSAGES`, `getUsdMxnRate`.
- Produces:
  - `fetchDesignAsset(ref: { designFileId: string; fileName: string }, signal?: AbortSignal): Promise<{ file: File; asset: DesignAsset }>` (throws on failure)
  - `LaserDesigner({ mxnPerUsd, initialFormatId, source }: { mxnPerUsd: number; initialFormatId?: LaserFormatId; source?: EditSource })` where `EditSource` is the type from `use-edit-line.ts`
  - `/etiquetas-laser?formato=<id>`, `?editar=<lineId>`, `?pedido=<orderId>&linea=<n>`

- [ ] **Step 1: `src/lib/design-files/fetch-design.ts`** (client-side; move the fetch/check/load block out of `use-edit-line.ts` and make that hook call it):

```ts
// Browser only: download a stored design file the requester may open and
// load it like a fresh upload (for editing and ordering again).
import { checkFile } from "@/lib/design-file/check-file";
import { loadDesign } from "@/lib/design-file/load-design";
import type { DesignAsset } from "@/lib/design-file/types";

export async function fetchDesignAsset(
  ref: { designFileId: string; fileName: string },
  signal?: AbortSignal,
): Promise<{ file: File; asset: DesignAsset }> {
  const response = await fetch(`/api/design-files/${ref.designFileId}`, { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const file = new File([await response.blob()], ref.fileName, {
    type: response.headers.get("Content-Type") ?? "",
  });
  const check = checkFile(file.name, file.size);
  if (!check.ok) throw new Error(check.error);
  return { file, asset: await loadDesign(file, check.format) };
}
```

- [ ] **Step 2: `use-laser-source.ts`** — loads a laser line once (cart line or order line) and hands it to the designer:

```ts
"use client";

import { useEffect, useRef, useState } from "react";
import { useCart } from "@/components/cart/cart-provider";
import type { EditSource } from "@/components/configurator/use-edit-line";
import type { LaserLabelConfig } from "@/lib/cart/kinds/laser-label";
import { KINDS } from "@/lib/cart/kinds";
import { fetchDesignAsset } from "@/lib/design-files/fetch-design";
import type { DesignAsset } from "@/lib/design-file/types";
import { getReorderLine } from "@/lib/orders/reorder-actions";

export type LaserSourceState =
  | { status: "off" }
  | { status: "loading" }
  | { status: "missing" }
  | {
      status: "ready";
      lineId: string | null;
      orderId: string | null;
      orderLabel: string | null;
      config: LaserLabelConfig;
      file: File;
      asset: DesignAsset;
    };

export function useLaserSource(source: EditSource | undefined): LaserSourceState {
  const { items, status } = useCart();
  const [state, setState] = useState<LaserSourceState>(source ? { status: "loading" } : { status: "off" });
  const started = useRef(false);
  useEffect(() => {
    if (!source || status !== "ready" || started.current) return;
    started.current = true;
    const controller = new AbortController();
    void (async () => {
      try {
        let raw: unknown = null;
        let orderLabel: string | null = null;
        if (source.from === "cart") {
          const item = items.find((i) => i.id === source.lineId);
          raw = item?.kind === "laser-label" ? item.config : null;
        } else {
          const line = await getReorderLine(source.orderId, source.position);
          if (line.ok && line.kind === "laser-label") {
            raw = line.config;
            orderLabel = line.orderLabel;
          }
        }
        const parsed = KINDS["laser-label"].newSchema!.safeParse(raw);
        if (!parsed.success) return setState({ status: "missing" });
        const config = parsed.data as LaserLabelConfig;
        const { file, asset } = await fetchDesignAsset(config.design, controller.signal);
        setState({
          status: "ready",
          lineId: source.from === "cart" ? source.lineId : null,
          orderId: source.from === "order" ? source.orderId : null,
          orderLabel,
          config,
          file,
          asset,
        });
      } catch {
        if (!controller.signal.aborted) setState({ status: "missing" });
      }
    })();
    return () => controller.abort();
  }, [source, status, items]);
  return state;
}
```

(If StrictMode's double effect aborts the first run, reset `started.current = false` in the cleanup when the load hadn't finished — mirror the pattern in `use-edit-line.ts`.)

- [ ] **Step 3: `label-preview.tsx`** — the selected label with the design, and the sheet view:

```tsx
"use client";

import type { CSSProperties } from "react";
import type { DesignAsset } from "@/lib/design-file/types";
import type { FitMode } from "@/lib/laser/fit";
import { LETTER_IN, labelRects, type LaserFormat } from "@/lib/laser/formats";
import { cn } from "@/lib/utils";

/** The design inside one label, as it will print (contain = whole, cover = cropped). */
export function LabelArt({
  asset,
  format,
  fit,
  className,
  style,
}: {
  asset: DesignAsset | null;
  format: LaserFormat;
  fit: FitMode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div
      className={cn("bg-card relative overflow-hidden border shadow-xs", className)}
      style={{
        aspectRatio: `${format.labelWidthIn} / ${format.labelHeightIn}`,
        borderRadius: format.cornerRadiusIn > 0 ? 6 : 2,
        ...style,
      }}
    >
      {asset?.kind === "image" ? (
        // eslint-disable-next-line @next/next/no-img-element -- local object URL
        <img src={asset.src} alt="" className="size-full" style={{ objectFit: fit }} draggable={false} />
      ) : (
        <div className="text-muted-foreground flex size-full items-center justify-center p-1 text-center text-[10px] font-semibold">
          {asset ? asset.format.toUpperCase() : "Tu diseño"}
        </div>
      )}
    </div>
  );
}

/** The whole letter sheet with the design in every position. */
export function SheetArt({ asset, format, fit }: { asset: DesignAsset | null; format: LaserFormat; fit: FitMode }) {
  return (
    <div
      className="bg-card relative mx-auto w-full max-w-sm border shadow-sm"
      style={{ aspectRatio: `${LETTER_IN.width} / ${LETTER_IN.height}` }}
      data-testid="laser-sheet"
    >
      {labelRects(format).map((r, i) => (
        <LabelArt
          key={i}
          asset={asset}
          format={format}
          fit={fit}
          className="absolute shadow-none"
          style={{
            left: `${(r.x / LETTER_IN.width) * 100}%`,
            top: `${(r.y / LETTER_IN.height) * 100}%`,
            width: `${(r.w / LETTER_IN.width) * 100}%`,
          }}
        />
      ))}
    </div>
  );
}
```

- [ ] **Step 4: `format-picker.tsx`:**

```tsx
"use client";

import type { DesignAsset } from "@/lib/design-file/types";
import { FIT_BADGE_TEXT, bestFormatId, fitBadge, type FitMode } from "@/lib/laser/fit";
import { LASER_FORMATS, formatInches, type LaserFormatId } from "@/lib/laser/formats";
import { cn } from "@/lib/utils";
import { LabelArt } from "./label-preview";

export function FormatPicker({
  asset,
  ratio,
  fit,
  value,
  onChange,
}: {
  asset: DesignAsset | null;
  /** The design's width ÷ height; null when unknown or not uploaded. */
  ratio: number | null;
  fit: FitMode;
  value: LaserFormatId;
  onChange: (id: LaserFormatId) => void;
}) {
  const best = ratio !== null ? bestFormatId(ratio) : null;
  return (
    <div role="radiogroup" aria-label="Formato de etiqueta" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {LASER_FORMATS.map((f) => {
        const selected = f.id === value;
        const badge = ratio !== null && best ? fitBadge(ratio, f, fit, best) : null;
        return (
          <button
            key={f.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(f.id)}
            data-testid={`laser-format-${f.id}`}
            className={cn(
              "bg-card hover:border-foreground/30 flex flex-col items-center gap-2 rounded-xl border p-3 text-center text-sm transition-colors",
              selected && "border-brand ring-brand/20 ring-4",
            )}
          >
            <div className="flex h-20 w-full items-center justify-center">
              <LabelArt asset={asset} format={f} fit={fit} className="max-h-20 max-w-full" style={{ height: f.labelHeightIn >= f.labelWidthIn ? "5rem" : undefined, width: f.labelWidthIn > f.labelHeightIn ? "100%" : undefined }} />
            </div>
            <span className="font-semibold">
              {formatInches(f.labelWidthIn)} × {formatInches(f.labelHeightIn)} in
            </span>
            <span className="text-muted-foreground text-xs">
              {f.perSheet} por hoja
            </span>
            {badge ? (
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                  badge === "best"
                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                    : "bg-amber-500/10 text-amber-700 dark:text-amber-400",
                )}
              >
                {FIT_BADGE_TEXT[badge]}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
```

- [ ] **Step 5: `laser-designer.tsx`** — requirements (all must be met):
  - State: `file: File | null`, `asset: DesignAsset | null`, `fileError`, `formatId` (initial `initialFormatId ?? "50"`), `fit: FitMode` ("contain"), `print: LaserPrint` ("bw"), `labels` (initial = `minPrintedSheets(formatId) × perSheet`), `view: "label" | "sheet"`, upload `busyLabel`, `feedback: AddFeedbackState`.
  - When a measurable design is uploaded and the customer hasn't picked a format yet (no `initialFormatId`, no source), auto-select `bestFormatId(ratio)`.
  - When `useLaserSource(source)` becomes ready: set file/asset/formatId/print/fit/labels from it; while loading, show "Cargando tu diseño…" and lock the controls.
  - Layout: same grid as the digital configurator (`grid ... lg:grid-cols-[1.4fr_1fr]`), header intro (eyebrow "Impresas en Monterrey", H1 "Etiquetas láser personalizadas", lead "Sube tu diseño, elige el tamaño y lo imprimimos en hojas carta, en blanco y negro o a color."). Left (sticky on desktop): a segmented "Etiqueta" / "Hoja" toggle and either `LabelArt` (large) or `SheetArt`. Right: four `StepCard`s:
    1. "Tu diseño": a file input (`accept={ACCEPT_ATTR}`, `data-testid="file-input"`) inside a drop area, and a file card (`data-testid="file-card"`) with the file name and "Cambiar archivo". Errors: "Ese tipo de archivo no es compatible." / "Tu archivo pesa más de lo permitido." (reuse wording from the digital `FileDrop` if present).
    2. "Elige tu etiqueta": `FormatPicker`; under it a callout (`data-testid="fit-note"`): "Lo ideal es un diseño de W × H in (proporción A : B)." + links "Descargar plantilla PDF" (`/api/laser/plantilla/<id>`) and "PNG" (`?tipo=png`); then, with a measurable design, `fitSentence(ratio, format, fit)`, and — only when it doesn't match — a two-option radio group "Completo, con bordes" / "Llenar y recortar"; with an unmeasurable design, "No podemos medir tu archivo; revisa que mida W × H in".
    3. "Impresión": radio cards "Blanco y negro" and "A color", each with `formatPrice(quote.sheetPriceMxn)` "por hoja" (quote recomputed per option).
    4. "Cantidad": number input of labels (`aria-label="Cantidad de etiquetas"`), parsed with `parseLabelCount` from `@/lib/configurator/label-count`; under it "Te entregamos N etiquetas en M hojas" and, when the request is below the minimum, "Mínimo M hojas (N etiquetas)".
  - Price card (bottom of the form, and a bar under the preview on desktop like the digital page): total, "U por etiqueta · M hojas · IVA incluido", button "Agregar al carrito" (or "Actualizar carrito" when editing a cart line), disabled without a file or while busy/cart loading.
  - Add to cart: upload the file with `uploadDesignFile` unless it is the source's unchanged file (reuse `config.design.designFileId`); then `add({ kind: "laser-label", config: { formatId, print, fit, labels, design }, quantity: 1 })`, or `replace(lineId, …)` when editing a cart line (then `router.push("/carrito")`). Feedback with `AddFeedback`.
  - Reordering (`source.from === "order"`): banner "Pidiendo de nuevo de tu pedido EY-…" with a "Ver pedido" link, like the digital configurator.
  - `?formato=` changes: selecting a format updates the URL with `router.replace` keeping other params.
  - Everything uses tokens; at 390 px nothing overflows (format grid is 2 columns).

- [ ] **Step 6: Page** `src/app/etiquetas-laser/page.tsx`:

```tsx
import type { Metadata } from "next";
import type { EditSource } from "@/components/configurator/use-edit-line";
import { LaserDesigner } from "@/components/laser/laser-designer";
import { getUsdMxnRate } from "@/lib/fx/banxico";
import { findLaserFormat } from "@/lib/laser/formats";

export const metadata: Metadata = {
  title: "Etiquetas láser personalizadas · EtiquetaYa",
  description:
    "Sube tu diseño y lo imprimimos en hojas carta, en 5 tamaños, a color o en blanco y negro.",
};

export const dynamic = "force-dynamic";

export default async function EtiquetasLaserPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const one = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : undefined);
  const linea = one("linea");
  const source: EditSource | undefined = one("editar")
    ? { from: "cart", lineId: one("editar")! }
    : one("pedido") && linea && /^\d{1,3}$/.test(linea)
      ? { from: "order", orderId: one("pedido")!, position: Number(linea) }
      : undefined;
  const fx = await getUsdMxnRate();
  const format = findLaserFormat(one("formato") ?? "");
  return (
    <main className="flex flex-1 flex-col">
      <LaserDesigner
        key={source ? JSON.stringify(source) : "new"}
        mxnPerUsd={fx.mxnPerUsd}
        initialFormatId={format?.id}
        source={source}
      />
    </main>
  );
}
```

- [ ] **Step 7: Visual check.** With the dev server running, add a throwaway Playwright spec `e2e/zz-shot.spec.ts` (delete it afterwards; never commit) that, for light and dark (`test.use({ colorScheme })`, `reducedMotion: "reduce"`) at 1280×900 and 390×844, opens `/etiquetas-laser`, uploads `makePdf(288, 288)` from `./fixtures/make-pdf` through `getByTestId("file-input")`, waits for the file card, and saves full-page screenshots to `/tmp/claude-1000/-home-aguirre-Documents-github/a0a10f57-6eca-4d56-8435-ad9a78e30cce/scratchpad/laser-designer-<theme>-<width>.png`. Run it with `pnpm exec playwright test e2e/zz-shot.spec.ts`. Check: badges appear, the fit note reads naturally, nothing overflows at 390 px. Adjust sizing classes if needed and say so in the report.

- [ ] **Step 8: Verify** — full gate.

- [ ] **Step 9: Commit**

```bash
git add src/lib/design-files/fetch-design.ts src/components/laser src/app/etiquetas-laser/page.tsx src/components/configurator/use-edit-line.ts
git commit -m "Add the laser label designer"
```

---

### Task 8: Site copy, e2e and docs

**Files:**
- Modify: `src/app/page.tsx`, `src/lib/site.ts` (+test), `e2e/site.spec.ts`, `e2e/home.spec.ts`
- Create: `e2e/laser.spec.ts`
- Modify: `CLAUDE.md`

- [ ] **Step 1: Copy.**
  - `src/lib/site.ts`: remove `tag: "Pronto"` from "Etiqueta láser"; update `site.test.ts` (no tag; keep href checks).
  - Homepage láser card: tag "Más económica" (drop "Próximamente · "); text "En hojas tamaño carta, en 5 tamaños estándar. A color o blanco y negro."; button becomes the primary-outline link "Crear etiqueta láser" → `/etiquetas-laser`. Comparison table: láser header without "Próximamente"; "Forma y tamaño" láser cell "5 tamaños estándar en hoja carta".
  - `e2e/home.spec.ts`: update the hero test (`"Más económica"`, link "Crear etiqueta láser" → `/etiquetas-laser`); `e2e/site.spec.ts`: the navbar test no longer expects "Pronto"; replace the old "/etiquetas-laser previews all formats" test with a smoke test that the H1 "Etiquetas láser personalizadas" is visible.

- [ ] **Step 2: `e2e/laser.spec.ts`** (local only, uploads need the staging Blob token):

```ts
import { expect, test } from "@playwright/test";
import { makePdf } from "./fixtures/make-pdf";

test.skip(!!process.env.CI, "Uploads need the staging Blob token (local only).");

test("a 3:2 design matches 1½ × 1 and goes to the cart in color", async ({ page }) => {
  await page.goto("/etiquetas-laser");
  await page.waitForLoadState("networkidle");
  await page.getByTestId("file-input").setInputFiles({
    name: "logo-3x2.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(216, 144),
  });
  await expect(page.getByTestId("file-card")).toContainText("logo-3x2.pdf");
  await expect(page.getByTestId("laser-format-50")).toContainText("✓ Encaja mejor");
  await expect(page.getByTestId("laser-format-50")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("fit-note")).toContainText(
    "✓ Tu diseño tiene la proporción correcta.",
  );
  await page.getByRole("radio", { name: /A color/ }).click();
  await page.getByLabel("Cantidad de etiquetas").fill("2010");
  await page.getByLabel("Cantidad de etiquetas").press("Enter");
  await expect(page.getByText("Te entregamos 2,050 etiquetas en 41 hojas")).toBeVisible();
  await page.getByRole("button", { name: "Agregar al carrito" }).filter({ visible: true }).click();
  await expect(page.getByText("Agregado al carrito.").filter({ visible: true })).toBeVisible({ timeout: 30_000 });

  await page.goto("/carrito");
  const line = page.getByTestId("cart-line");
  await expect(line).toContainText("Etiquetas láser personalizadas");
  await expect(line).toContainText("A color");
  await expect(line).toContainText("2,050 etiquetas (41 hojas)");

  await line.getByRole("link", { name: "Editar" }).click();
  await expect(page).toHaveURL(/\/etiquetas-laser\?editar=/);
  await expect(page.getByTestId("laser-format-50")).toHaveAttribute("aria-checked", "true", { timeout: 30_000 });
});

test("a square design on a wide label explains borders and cropping", async ({ page }) => {
  await page.goto("/etiquetas-laser?formato=30");
  await page.waitForLoadState("networkidle");
  await page.getByTestId("file-input").setInputFiles({
    name: "cuadrado.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(288, 288),
  });
  await page.getByTestId("laser-format-30").click();
  await expect(page.getByTestId("fit-note")).toContainText(
    "Tu archivo es cuadrado: quedarán bordes a los lados.",
  );
  await page.getByRole("radio", { name: "Llenar y recortar" }).click();
  await expect(page.getByTestId("fit-note")).toContainText(
    "Tu archivo es cuadrado: se recortará arriba y abajo.",
  );
});

test("templates download for each format", async ({ request }) => {
  const pdf = await request.get("/api/laser/plantilla/80");
  expect(pdf.headers()["content-type"]).toContain("application/pdf");
  const png = await request.get("/api/laser/plantilla/80?tipo=png");
  expect(png.headers()["content-type"]).toContain("image/png");
  expect((await request.get("/api/laser/plantilla/84")).status()).toBe(404);
});
```

(The third test needs no upload; move it outside the `test.skip` scope so CI runs it — put it in `e2e/site.spec.ts` instead.)

- [ ] **Step 3: Docs.** CLAUDE.md: laser formats (5, ids, models; margins provisional), laser pricing rule and constants (`src/lib/laser/pricing.ts`, `src/lib/pricing/list-price.ts`, printed minimum `TODO(owner)`), blank sheets as packs of 250 with live price (`Variant.priceUsd`, `variantPriceMxn`), the designer (`/etiquetas-laser`, `src/components/laser/`, fit rules in `src/lib/laser/fit.ts`, templates route), the `laser-label` kind, and `KIND_EDIT_PATH`. Remove any "Próximamente" mention for láser.

- [ ] **Step 4: Verify** — full gate, then the whole `pnpm test:e2e` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/app/page.tsx src/lib/site.ts src/lib/site.test.ts e2e/site.spec.ts e2e/home.spec.ts e2e/laser.spec.ts CLAUDE.md
git commit -m "Launch the laser labels: copy, end-to-end tests and docs"
```
