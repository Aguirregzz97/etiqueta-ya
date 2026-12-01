# Site Structure, Home Page and Catalog Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the single-page configurator into a six-route site: a shared header and footer, a home page, the digital configurator at a new address, a laser "Próximamente" page, and four catalog product pages driven by typed data.

**Architecture:**
- Pure data lives in `src/lib/laser/formats.ts` (the six US Letter layouts) and `src/lib/catalog/products.ts` (products, variants, price helpers), and is unit-tested.
- Presentation lives in `src/components/site/` (header, footer, illustrations) and `src/components/catalog/` (the shared product page).
- Each route is a thin server component.
- Animations are plain CSS in `globals.css`, with no new runtime dependency. The only additions are two vendored shadcn components.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript 6, Tailwind 4, shadcn `base-nova` on `@base-ui/react`, Vitest 5, Playwright 1.65, pnpm.

**Spec:** `docs/superpowers/specs/2026-12-01-site-structure-design.md`

## Global Constraints

- Customer-facing copy is Spanish (Mexico). Code, identifiers, comments and commits are in English.
- Routes, exactly: `/`, `/etiquetas-digitales`, `/etiquetas-laser`, `/hojas-laser`, `/rollos-termicos`, `/impresoras`, `/software`. `/configurador` permanently redirects (308) to `/etiquetas-digitales`.
- Every catalog price starts as `null`. A null price renders exactly `Precio por confirmar`. Never invent a price.
- `CONTACT = { email: null, whatsapp: null }`. A null contact value is not rendered.
- The cart button text is exactly `Agregar al carrito · Próximamente`, and it is always `disabled`.
- Laser sheet sizes live only in `src/lib/laser/formats.ts`. Nothing else hardcodes a label size.
- shadcn components are installed with `pnpm dlx shadcn@latest add <name>`, never hand-written (`CLAUDE.md`). Files in `src/components/ui/` are not edited.
- No new npm runtime dependencies. Animations are CSS only, using `tw-animate-css` and plain CSS.
- Every animation is disabled under `prefers-reduced-motion: reduce`.
- Accent colour: `--brand` ≈ `#ff7a45` and `--brand-2` ≈ `#ffc24b`, used sparingly.
- Before each commit, all of these must pass: `pnpm test`, `pnpm lint`, `pnpm format:check`, `npx tsc --noEmit`, `pnpm build`. Also run `pnpm test:e2e` when a task touches UI.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## File Structure

| Path | Responsibility |
|---|---|
| `src/lib/laser/formats.ts` (+ test) | The six laser layouts, label rectangles, inch formatting |
| `src/lib/catalog/products.ts` (+ test) | Product and variant data, plus the price and variant helpers |
| `src/lib/site.ts` | Navigation groups and contact info |
| `src/app/etiquetas-digitales/page.tsx` | The configurator route, moved from `src/app/configurador/` |
| `next.config.ts` | The `/configurador` redirect |
| `src/components/site/site-header.tsx` | Sticky header: desktop navigation menu and phone sheet |
| `src/components/site/site-footer.tsx` | Footer |
| `src/components/site/sheet-diagram.tsx` | SVG of a Letter sheet for one laser format |
| `src/components/site/roll-diagram.tsx` | SVG of a thermal roll |
| `src/components/site/product-art.tsx` | Line art for printers and software |
| `src/components/site/hero-art.tsx` | Hero label-stack illustration |
| `src/app/etiquetas-laser/page.tsx` | "Próximamente" page showing all six formats |
| `src/components/catalog/product-page.tsx` | Shared client product page |
| `src/components/catalog/product-route.tsx` | Server wrapper: reads `searchParams`, builds metadata |
| `src/app/{hojas-laser,rollos-termicos,impresoras,software}/page.tsx` | Thin catalog routes |
| `src/app/page.tsx` | Home page |
| `src/app/globals.css` | `--header-h`, brand tokens, motion classes |
| `e2e/site.spec.ts` | Navigation, redirect, catalog and home e2e tests |

---

### Task 1: Laser formats

**Files:**
- Create: `src/lib/laser/formats.ts`
- Test: `src/lib/laser/formats.test.ts`

**Interfaces:**
- Produces:
  - `type LaserFormatId = "1" | "2" | "6" | "10" | "14" | "30"`
  - `interface LaserFormat { id; perSheet; cols; rows; labelWidthIn; labelHeightIn; marginTopIn; marginLeftIn; gapXIn; gapYIn; cornerRadiusIn; reference? }`
  - `LETTER_IN = { width: 8.5, height: 11 }`
  - `LASER_FORMATS: readonly LaserFormat[]`, ordered 1, 2, 6, 10, 14, 30
  - `findLaserFormat(id: string): LaserFormat | undefined`
  - `interface LabelRect { x: number; y: number; w: number; h: number }`
  - `labelRects(format: LaserFormat): LabelRect[]`, row-major, in inches
  - `formatInches(value: number): string`, which gives up to 2 decimals with trailing zeros dropped (`3.3333 → "3.33"`, `4 → "4"`)

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/laser/formats.test.ts
import { describe, expect, it } from "vitest";
import {
  LASER_FORMATS,
  LETTER_IN,
  findLaserFormat,
  formatInches,
  labelRects,
} from "./formats";

const EPS = 1e-9;

describe("LASER_FORMATS", () => {
  it("lists the six formats in order", () => {
    expect(LASER_FORMATS.map((f) => f.id)).toEqual([
      "1",
      "2",
      "6",
      "10",
      "14",
      "30",
    ]);
  });

  it.each(LASER_FORMATS)("format $id: grid matches perSheet and id", (f) => {
    expect(f.cols * f.rows).toBe(f.perSheet);
    expect(String(f.perSheet)).toBe(f.id);
    expect(labelRects(f)).toHaveLength(f.perSheet);
  });

  it.each(LASER_FORMATS)("format $id: every label fits on Letter", (f) => {
    for (const r of labelRects(f)) {
      expect(r.x).toBeGreaterThanOrEqual(-EPS);
      expect(r.y).toBeGreaterThanOrEqual(-EPS);
      expect(r.x + r.w).toBeLessThanOrEqual(LETTER_IN.width + EPS);
      expect(r.y + r.h).toBeLessThanOrEqual(LETTER_IN.height + EPS);
    }
  });

  it.each(LASER_FORMATS)("format $id: labels never overlap", (f) => {
    const rects = labelRects(f);
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i];
        const b = rects[j];
        const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        expect(overlapX <= EPS || overlapY <= EPS).toBe(true);
      }
    }
  });

  it("places 30-up labels on the Avery 5160 grid", () => {
    const rects = labelRects(findLaserFormat("30")!);
    expect(rects[0]).toEqual({ x: 0.1875, y: 0.5, w: 2.625, h: 1 });
    expect(rects[1].x).toBeCloseTo(0.1875 + 2.625 + 0.125, 12);
    expect(rects[3].y).toBeCloseTo(1.5, 12);
  });
});

describe("findLaserFormat", () => {
  it("finds by id and returns undefined otherwise", () => {
    expect(findLaserFormat("10")?.perSheet).toBe(10);
    expect(findLaserFormat("7")).toBeUndefined();
  });
});

describe("formatInches", () => {
  it("keeps up to two decimals", () => {
    expect(formatInches(4)).toBe("4");
    expect(formatInches(10 / 3)).toBe("3.33");
    expect(formatInches(2.625)).toBe("2.63");
    expect(formatInches(8.5)).toBe("8.5");
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm vitest run src/lib/laser/formats.test.ts`
Expected: FAIL, "Failed to resolve import ./formats"

- [ ] **Step 3: Write the implementation**

```ts
// src/lib/laser/formats.ts
// US Letter laser label sheets. The single source of truth for label sizes,
// used by /hojas-laser, /etiquetas-laser and the laser configurator.

export type LaserFormatId = "1" | "2" | "6" | "10" | "14" | "30";

export interface LaserFormat {
  /** Labels per sheet as a string; used in URLs (?formato=10). */
  id: LaserFormatId;
  perSheet: number;
  cols: number;
  rows: number;
  labelWidthIn: number;
  labelHeightIn: number;
  /** Sheet edge → first row. */
  marginTopIn: number;
  /** Sheet edge → first column. */
  marginLeftIn: number;
  /** Between columns. */
  gapXIn: number;
  /** Between rows. */
  gapYIn: number;
  /** 0 = square corners. */
  cornerRadiusIn: number;
  reference?: string;
}

export const LETTER_IN = { width: 8.5, height: 11 } as const;

// TODO(owner): confirm against our sheets. These are the standard Avery
// layouts, used provisionally until the owner sends the real measurements.
export const LASER_FORMATS: readonly LaserFormat[] = [
  {
    id: "1",
    perSheet: 1,
    cols: 1,
    rows: 1,
    labelWidthIn: 8.5,
    labelHeightIn: 11,
    marginTopIn: 0,
    marginLeftIn: 0,
    gapXIn: 0,
    gapYIn: 0,
    cornerRadiusIn: 0,
    reference: "Avery 5165",
  },
  {
    id: "2",
    perSheet: 2,
    cols: 1,
    rows: 2,
    labelWidthIn: 8.5,
    labelHeightIn: 5.5,
    marginTopIn: 0,
    marginLeftIn: 0,
    gapXIn: 0,
    gapYIn: 0,
    cornerRadiusIn: 0,
    reference: "Avery 5126",
  },
  {
    id: "6",
    perSheet: 6,
    cols: 2,
    rows: 3,
    labelWidthIn: 4,
    labelHeightIn: 10 / 3,
    marginTopIn: 0.5,
    marginLeftIn: 0.15625,
    gapXIn: 0.1875,
    gapYIn: 0,
    cornerRadiusIn: 0.125,
    reference: "Avery 5164",
  },
  {
    id: "10",
    perSheet: 10,
    cols: 2,
    rows: 5,
    labelWidthIn: 4,
    labelHeightIn: 2,
    marginTopIn: 0.5,
    marginLeftIn: 0.15625,
    gapXIn: 0.1875,
    gapYIn: 0,
    cornerRadiusIn: 0.125,
    reference: "Avery 5163",
  },
  {
    id: "14",
    perSheet: 14,
    cols: 2,
    rows: 7,
    labelWidthIn: 4,
    labelHeightIn: 4 / 3,
    marginTopIn: (11 - 7 * (4 / 3)) / 2,
    marginLeftIn: 0.15625,
    gapXIn: 0.1875,
    gapYIn: 0,
    cornerRadiusIn: 0.125,
    reference: "Avery 5162",
  },
  {
    id: "30",
    perSheet: 30,
    cols: 3,
    rows: 10,
    labelWidthIn: 2.625,
    labelHeightIn: 1,
    marginTopIn: 0.5,
    marginLeftIn: 0.1875,
    gapXIn: 0.125,
    gapYIn: 0,
    cornerRadiusIn: 0.0625,
    reference: "Avery 5160",
  },
];

export function findLaserFormat(id: string): LaserFormat | undefined {
  return LASER_FORMATS.find((f) => f.id === id);
}

export interface LabelRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Every label's rectangle on the sheet, row by row, in inches. */
export function labelRects(format: LaserFormat): LabelRect[] {
  const rects: LabelRect[] = [];
  for (let row = 0; row < format.rows; row++) {
    for (let col = 0; col < format.cols; col++) {
      rects.push({
        x: format.marginLeftIn + col * (format.labelWidthIn + format.gapXIn),
        y: format.marginTopIn + row * (format.labelHeightIn + format.gapYIn),
        w: format.labelWidthIn,
        h: format.labelHeightIn,
      });
    }
  }
  return rects;
}

/** Up to two decimals, trailing zeros dropped: 10/3 → "3.33", 4 → "4". */
export function formatInches(value: number): string {
  return String(Number(value.toFixed(2)));
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm vitest run src/lib/laser/formats.test.ts`
Expected: PASS (all tests)

- [ ] **Step 5: Run the checks and commit**

```bash
pnpm lint && npx tsc --noEmit && pnpm format:check
git add src/lib/laser
git commit -m "feat(laser): add US Letter laser sheet formats

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Catalog data and price helpers

**Files:**
- Create: `src/lib/catalog/products.ts`
- Test: `src/lib/catalog/products.test.ts`

**Interfaces:**
- Consumes: `LASER_FORMATS`, `LaserFormatId`, `formatInches` from Task 1.
- Produces:
  - `type ProductSlug = "hojas-laser" | "rollos-termicos" | "impresoras" | "software"`
  - `type ProductArtKind = "sheet" | "roll" | "printer" | "software"`
  - `interface Variant { id; label; specs; sellingUnit; priceMxn: number | null; laserFormatId?: LaserFormatId; rollLabelIn?: { widthIn: number; heightIn: number } }`
  - `interface Product { slug; name; tagline; description; highlights; variants; variantParam: "formato" | "variante"; variantTitle; art: ProductArtKind; brandNote?; externalLink?: { label; href } }`
  - `PRODUCTS: readonly Product[]`, ordered hojas-laser, rollos-termicos, impresoras, software
  - `getProduct(slug: ProductSlug): Product`
  - `findVariant(product: Product, id: string | undefined): Variant`, which falls back to the first variant
  - `fromPrice(product: Product): number | null`
  - `formatPrice(priceMxn: number | null): string`

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/catalog/products.test.ts
import { describe, expect, it } from "vitest";
import { findLaserFormat } from "@/lib/laser/formats";
import {
  PRODUCTS,
  findVariant,
  formatPrice,
  fromPrice,
  getProduct,
  type Product,
} from "./products";

describe("PRODUCTS", () => {
  it("has the four catalog products in order", () => {
    expect(PRODUCTS.map((p) => p.slug)).toEqual([
      "hojas-laser",
      "rollos-termicos",
      "impresoras",
      "software",
    ]);
  });

  it.each(PRODUCTS)("$slug: variant ids are unique and non-empty", (p) => {
    expect(p.variants.length).toBeGreaterThan(0);
    const ids = p.variants.map((v) => v.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("offers every laser format as a pack of 100 sheets", () => {
    const sheets = getProduct("hojas-laser");
    expect(sheets.variants.map((v) => v.id)).toEqual([
      "1",
      "2",
      "6",
      "10",
      "14",
      "30",
    ]);
    for (const v of sheets.variants) {
      expect(findLaserFormat(v.laserFormatId ?? "")).toBeDefined();
      expect(v.sellingUnit).toBe("Paquete de 100 hojas");
    }
    expect(findVariant(sheets, "10").specs[0]).toBe(
      "10 etiquetas de 4 × 2 in",
    );
  });

  it("offers the four thermal roll sizes", () => {
    const rolls = getProduct("rollos-termicos");
    expect(rolls.variants.map((v) => v.id)).toEqual([
      "4x6",
      "4x4",
      "4x2",
      "4x1",
    ]);
    expect(findVariant(rolls, "4x2").rollLabelIn).toEqual({
      widthIn: 4,
      heightIn: 2,
    });
  });

  it("starts with every price unknown", () => {
    for (const p of PRODUCTS) {
      for (const v of p.variants) expect(v.priceMxn).toBeNull();
    }
  });
});

describe("findVariant", () => {
  const sheets = getProduct("hojas-laser");
  it("finds by id and falls back to the first variant", () => {
    expect(findVariant(sheets, "30").id).toBe("30");
    expect(findVariant(sheets, "nope").id).toBe("1");
    expect(findVariant(sheets, undefined).id).toBe("1");
  });
});

describe("price helpers", () => {
  const withPrices = (prices: (number | null)[]): Product => ({
    ...getProduct("rollos-termicos"),
    variants: prices.map((priceMxn, i) => ({
      id: `v${i}`,
      label: `v${i}`,
      specs: [],
      sellingUnit: "x",
      priceMxn,
    })),
  });

  it("fromPrice is the cheapest known price", () => {
    expect(fromPrice(withPrices([null, 320, 250, null]))).toBe(250);
    expect(fromPrice(withPrices([null, null]))).toBeNull();
  });

  it("formatPrice shows MXN or the placeholder text", () => {
    expect(formatPrice(1234)).toBe("$1,234.00");
    expect(formatPrice(null)).toBe("Precio por confirmar");
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm vitest run src/lib/catalog/products.test.ts`
Expected: FAIL, "Failed to resolve import ./products"

- [ ] **Step 3: Write the implementation**

```ts
// src/lib/catalog/products.ts
// Catalog of ready-made products. Prices are MXN with IVA included; null
// means the owner has not set a price yet ("Precio por confirmar").
import {
  LASER_FORMATS,
  formatInches,
  type LaserFormatId,
} from "@/lib/laser/formats";

export type ProductSlug =
  | "hojas-laser"
  | "rollos-termicos"
  | "impresoras"
  | "software";

export type ProductArtKind = "sheet" | "roll" | "printer" | "software";

export interface Variant {
  /** Unique within its product; used in the URL. */
  id: string;
  /** Chip text. */
  label: string;
  specs: string[];
  sellingUnit: string;
  /** MXN, IVA included. null = "Precio por confirmar". */
  priceMxn: number | null;
  laserFormatId?: LaserFormatId;
  rollLabelIn?: { widthIn: number; heightIn: number };
}

export interface Product {
  slug: ProductSlug;
  name: string;
  tagline: string;
  description: string;
  highlights: string[];
  variants: Variant[];
  variantParam: "formato" | "variante";
  /** Heading above the variant chips. */
  variantTitle: string;
  art: ProductArtKind;
  brandNote?: string;
  externalLink?: { label: string; href: string };
}

const laserSheetVariants: Variant[] = LASER_FORMATS.map((f) => ({
  id: f.id,
  label: `${f.perSheet} por hoja`,
  specs: [
    `${f.perSheet} ${f.perSheet === 1 ? "etiqueta" : "etiquetas"} de ${formatInches(f.labelWidthIn)} × ${formatInches(f.labelHeightIn)} in`,
    "Hoja carta (8.5 × 11 in)",
    f.cornerRadiusIn > 0 ? "Esquinas redondeadas" : "Esquinas rectas",
    ...(f.reference ? [`Equivalente a ${f.reference}`] : []),
  ],
  sellingUnit: "Paquete de 100 hojas",
  priceMxn: null,
  laserFormatId: f.id,
}));

const rollVariants: Variant[] = [6, 4, 2, 1].map((heightIn) => ({
  id: `4x${heightIn}`,
  label: `4 × ${heightIn} in`,
  specs: [
    `Etiqueta de 4 × ${heightIn} in`,
    "500 etiquetas por rollo",
    "Para impresoras térmicas de transferencia de hasta 4 in",
  ],
  sellingUnit: "Rollo de 500 etiquetas",
  priceMxn: null,
  rollLabelIn: { widthIn: 4, heightIn },
}));

export const PRODUCTS: readonly Product[] = [
  {
    slug: "hojas-laser",
    name: "Hojas de etiquetas láser",
    tagline:
      "Hojas carta en blanco para imprimir tus etiquetas en cualquier impresora láser.",
    description:
      "Elige cuántas etiquetas quieres por hoja. Imprime desde Word, Canva o DinLabel en tu propia impresora.",
    highlights: [
      "Papel blanco autoadherible",
      "Seis formatos, de 1 a 30 etiquetas por hoja",
      "Paquetes de 100 hojas",
      "Compatibles con plantillas Avery",
    ],
    variants: laserSheetVariants,
    variantParam: "formato",
    variantTitle: "Formato",
    art: "sheet",
  },
  {
    slug: "rollos-termicos",
    name: "Rollos de etiquetas térmicas",
    tagline:
      "Rollos en blanco para impresoras térmicas de transferencia de hasta 4 in.",
    description:
      "Etiquetas para envíos, inventario y códigos de barras. 500 etiquetas por rollo.",
    highlights: [
      "Cuatro tamaños: 4×6, 4×4, 4×2 y 4×1 in",
      "500 etiquetas por rollo",
      "Para impresión térmica de transferencia con ribbon",
    ],
    variants: rollVariants,
    variantParam: "variante",
    variantTitle: "Tamaño",
    art: "roll",
  },
  {
    slug: "impresoras",
    name: "Impresoras térmicas",
    tagline: "Impresoras compactas para etiquetas de hasta 4 in de ancho.",
    description:
      "Imprime etiquetas de envío, inventario y códigos de barras en tu negocio, al momento.",
    highlights: [
      "Etiquetas de hasta 4 in de ancho",
      "Compatibles con nuestros rollos térmicos",
      "Funcionan con DinLabel",
    ],
    variants: [
      {
        id: "compacta",
        label: "Compacta 4 in",
        specs: [
          "Impresora térmica compacta",
          "Imprime etiquetas de hasta 4 in de ancho",
        ],
        sellingUnit: "Pieza",
        priceMxn: null,
      },
    ],
    variantParam: "variante",
    variantTitle: "Modelo",
    art: "printer",
  },
  {
    slug: "software",
    name: "DinLabel",
    tagline:
      "Software para diseñar e imprimir etiquetas con información variable.",
    description:
      "Diseña tus etiquetas una vez e imprime cientos con datos de Excel: códigos de barras, precios, lotes y más.",
    highlights: [
      "Códigos de barras EAN-13, EAN-8, UPC-E y Code 39",
      "Códigos 2D QR y DataMatrix",
      "Datos variables desde Excel, CSV o texto",
      "Impresoras láser y térmicas de transferencia",
      "Windows 7, 8, 10 y 11",
    ],
    variants: [
      {
        id: "licencia",
        label: "Licencia",
        specs: ["Licencia de DinLabel", "Para Windows 7 a 11"],
        sellingUnit: "Licencia",
        priceMxn: null,
      },
    ],
    variantParam: "variante",
    variantTitle: "Licencia",
    art: "software",
    brandNote: "Marca de terceros",
    externalLink: {
      label: "Descargar demo",
      href: "https://ctetiquetas.com",
    },
  },
];

export function getProduct(slug: ProductSlug): Product {
  const product = PRODUCTS.find((p) => p.slug === slug);
  if (!product) throw new Error(`Unknown product: ${slug}`);
  return product;
}

/** The variant with this id, or the first variant. */
export function findVariant(
  product: Product,
  id: string | undefined,
): Variant {
  return product.variants.find((v) => v.id === id) ?? product.variants[0];
}

/** Cheapest known price among the variants; null when none is known. */
export function fromPrice(product: Product): number | null {
  const known = product.variants
    .map((v) => v.priceMxn)
    .filter((p): p is number => p !== null);
  return known.length > 0 ? Math.min(...known) : null;
}

const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
});

export function formatPrice(priceMxn: number | null): string {
  return priceMxn === null ? "Precio por confirmar" : mxn.format(priceMxn);
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm vitest run src/lib/catalog/products.test.ts`
Expected: PASS

- [ ] **Step 5: Run the checks and commit**

```bash
pnpm test && pnpm lint && npx tsc --noEmit && pnpm format:check
git add src/lib/catalog
git commit -m "feat(catalog): add product catalog data and price helpers

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Move the configurator to `/etiquetas-digitales`

**Files:**
- Move: `src/app/configurador/page.tsx` → `src/app/etiquetas-digitales/page.tsx`
- Modify: `next.config.ts`
- Modify: `src/app/page.tsx:16` (the link)
- Modify: `e2e/configurator.spec.ts:15` (`openConfigurator`)
- Create: `e2e/site.spec.ts`

**Interfaces:**
- Produces: the route `/etiquetas-digitales`, which renders the configurator with an `h1`, and the redirect `/configurador` → `/etiquetas-digitales`.

- [ ] **Step 1: Write the failing e2e test**

```ts
// e2e/site.spec.ts
import { expect, test } from "@playwright/test";

test("the old configurator address redirects", async ({ page }) => {
  const response = await page.goto("/configurador");
  expect(response?.url()).toMatch(/\/etiquetas-digitales$/);
  await expect(
    page.getByRole("heading", { level: 1, name: /etiquetas digitales/i }),
  ).toBeAttached();
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm test:e2e e2e/site.spec.ts`
Expected: FAIL (`/configurador` still renders without redirecting)

- [ ] **Step 3: Move the route and add the redirect**

```bash
git mv src/app/configurador src/app/etiquetas-digitales
```

Replace `next.config.ts` with:

```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      {
        source: "/configurador",
        destination: "/etiquetas-digitales",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
```

In `src/app/etiquetas-digitales/page.tsx`:
- Rename the component `ConfiguradorPage` to `EtiquetasDigitalesPage`.
- Set `metadata.title` to `"Etiquetas digitales personalizadas · EtiquetaYa"`.
- Add a screen-reader heading as the first child of `<main>`: `<h1 className="sr-only">Etiquetas digitales personalizadas</h1>`.
- Keep everything else, including the page's own `<header>`. Task 4 removes that header.

In `src/app/page.tsx`, change `href="/configurador"` to `href="/etiquetas-digitales"`.

In `e2e/configurator.spec.ts`, change `await page.goto("/configurador");` to `await page.goto("/etiquetas-digitales");`.

- [ ] **Step 4: Run the e2e tests to verify they pass**

Run: `pnpm test:e2e`
Expected: PASS (all configurator specs plus the redirect)

- [ ] **Step 5: Run the checks and commit**

```bash
pnpm test && pnpm lint && npx tsc --noEmit && pnpm format:check && pnpm build
git add -A src/app next.config.ts e2e
git commit -m "feat: move configurator to /etiquetas-digitales with redirect

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Site header, footer and navigation data

**Files:**
- Create via the shadcn CLI: `src/components/ui/navigation-menu.tsx`, `src/components/ui/sheet.tsx`
- Create: `src/lib/site.ts`
- Create: `src/components/site/site-header.tsx`
- Create: `src/components/site/site-footer.tsx`
- Modify: `src/app/layout.tsx`
- Modify: `src/app/globals.css` (`--header-h`)
- Modify: `src/app/etiquetas-digitales/page.tsx` (remove the page header)
- Modify: `src/components/configurator/configurator.tsx:46` (sticky offset and height)
- Modify: `src/app/page.tsx` (remove the absolute `ModeToggle`)
- Test: `e2e/site.spec.ts`

**Interfaces:**
- Produces:
  - `interface NavLink { href: string; label: string; description: string }`
  - `interface NavGroup { label: string; links: NavLink[] }`
  - `NAV_GROUPS: readonly NavGroup[]`
  - `CONTACT: { email: string | null; whatsapp: string | null }`
  - `<SiteHeader />` and `<SiteFooter />`
  - the CSS variable `--header-h: 3.5rem`

- [ ] **Step 1: Install the shadcn components**

```bash
pnpm dlx shadcn@latest add navigation-menu sheet
```

Expected: this creates `src/components/ui/navigation-menu.tsx` and `src/components/ui/sheet.tsx`. Read both files before using them.
- `NavigationMenuLink` takes Base UI's `render` prop.
- `Sheet` is controlled with `open` and `onOpenChange`.
- `SheetContent` takes `side`.

- [ ] **Step 2: Write the failing e2e tests** (append to `e2e/site.spec.ts`)

```ts
test("the desktop menu lists both groups", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Para imprimir tú mismo" })
    .click();
  // Match the menu items by their descriptions; the footer has plain links.
  await expect(
    page.getByRole("link", { name: /Hojas carta en blanco/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /DinLabel para diseñar/ }),
  ).toBeVisible();
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the menu opens and navigates", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Abrir menú" }).click();
    const menu = page.getByRole("dialog");
    await menu.getByRole("link", { name: /Digitales/ }).click();
    await expect(page).toHaveURL(/\/etiquetas-digitales$/);
    await expect(menu).toBeHidden();
  });
});
```

- [ ] **Step 3: Run them to verify they fail**

Run: `pnpm test:e2e e2e/site.spec.ts`
Expected: FAIL (there is no "Para imprimir tú mismo" button and no "Abrir menú" button)

- [ ] **Step 4: Add the navigation data**

```ts
// src/lib/site.ts
export interface NavLink {
  href: string;
  label: string;
  description: string;
}

export interface NavGroup {
  label: string;
  links: NavLink[];
}

export const NAV_GROUPS: readonly NavGroup[] = [
  {
    label: "Etiquetas personalizadas",
    links: [
      {
        href: "/etiquetas-digitales",
        label: "Digitales",
        description: "Satín o BOPP, laminado, cualquier forma y tamaño.",
      },
      {
        href: "/etiquetas-laser",
        label: "Láser",
        description: "Papel en 6 formatos carta, blanco y negro o color.",
      },
    ],
  },
  {
    label: "Para imprimir tú mismo",
    links: [
      {
        href: "/hojas-laser",
        label: "Hojas láser",
        description: "Hojas carta en blanco, paquetes de 100.",
      },
      {
        href: "/rollos-termicos",
        label: "Rollos térmicos",
        description: "4×6, 4×4, 4×2 y 4×1 in · 500 por rollo.",
      },
      {
        href: "/impresoras",
        label: "Impresoras",
        description: "Térmicas compactas de hasta 4 in.",
      },
      {
        href: "/software",
        label: "Software",
        description: "DinLabel para diseñar e imprimir etiquetas.",
      },
    ],
  },
];

/** Shown in the footer; null values are not rendered. */
export const CONTACT: { email: string | null; whatsapp: string | null } = {
  email: null,
  whatsapp: null,
};
```

- [ ] **Step 5: Add `--header-h` to `src/app/globals.css`**

Inside the existing `:root { … }` block, add:

```css
  --header-h: 3.5rem;
```

- [ ] **Step 6: Write the header**

```tsx
// src/components/site/site-header.tsx
"use client";

import { MenuIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ModeToggle } from "@/components/mode-toggle";
import { Button } from "@/components/ui/button";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "@/components/ui/navigation-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { NAV_GROUPS } from "@/lib/site";
import { cn } from "@/lib/utils";

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <header className="bg-background/80 supports-backdrop-filter:bg-background/60 sticky top-0 z-40 h-(--header-h) border-b backdrop-blur">
      <div className="mx-auto flex h-full max-w-7xl items-center gap-6 px-4 lg:px-8">
        <Link href="/" className="text-lg font-semibold tracking-tight">
          Etiqueta<span className="text-brand">Ya</span>
        </Link>

        <NavigationMenu className="hidden md:flex">
          <NavigationMenuList>
            {NAV_GROUPS.map((group) => (
              <NavigationMenuItem key={group.label}>
                <NavigationMenuTrigger>{group.label}</NavigationMenuTrigger>
                <NavigationMenuContent>
                  <ul className="grid w-[26rem] gap-1 p-2">
                    {group.links.map((link) => (
                      <li key={link.href}>
                        <NavigationMenuLink
                          render={<Link href={link.href} />}
                          aria-current={
                            pathname === link.href ? "page" : undefined
                          }
                          className="flex-col items-start gap-0.5"
                        >
                          <span className="font-medium">{link.label}</span>
                          <span className="text-muted-foreground text-xs">
                            {link.description}
                          </span>
                        </NavigationMenuLink>
                      </li>
                    ))}
                  </ul>
                </NavigationMenuContent>
              </NavigationMenuItem>
            ))}
          </NavigationMenuList>
        </NavigationMenu>

        <div className="ml-auto flex items-center gap-1">
          <ModeToggle />
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="md:hidden"
                  aria-label="Abrir menú"
                />
              }
            >
              <MenuIcon />
            </SheetTrigger>
            <SheetContent side="right" className="w-80 max-w-[85vw]">
              <SheetHeader>
                <SheetTitle>Menú</SheetTitle>
              </SheetHeader>
              <nav aria-label="Menú principal" className="space-y-6 px-4 pb-6">
                {NAV_GROUPS.map((group) => (
                  <div key={group.label} className="space-y-2">
                    <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                      {group.label}
                    </p>
                    <ul className="space-y-1">
                      {group.links.map((link) => (
                        <li key={link.href}>
                          <Link
                            href={link.href}
                            onClick={() => setOpen(false)}
                            aria-current={
                              pathname === link.href ? "page" : undefined
                            }
                            className={cn(
                              "hover:bg-muted block rounded-lg px-3 py-2 transition-colors",
                              pathname === link.href && "bg-muted",
                            )}
                          >
                            <span className="block font-medium">
                              {link.label}
                            </span>
                            <span className="text-muted-foreground block text-xs">
                              {link.description}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
```

`text-brand` resolves after Task 5 adds the token. Until then it is a no-op class, which is acceptable for this task.

- [ ] **Step 7: Write the footer**

```tsx
// src/components/site/site-footer.tsx
import Link from "next/link";
import { CONTACT, NAV_GROUPS } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 text-sm sm:grid-cols-3 lg:px-8">
        <div className="space-y-2">
          <p className="font-semibold">EtiquetaYa</p>
          <p className="text-muted-foreground">Monterrey, Nuevo León</p>
          {CONTACT.email ? (
            <p className="text-muted-foreground">{CONTACT.email}</p>
          ) : null}
          {CONTACT.whatsapp ? (
            <p className="text-muted-foreground">
              WhatsApp {CONTACT.whatsapp}
            </p>
          ) : null}
        </div>
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="space-y-2">
            <p className="font-semibold">{group.label}</p>
            <ul className="space-y-1">
              {group.links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="text-muted-foreground mx-auto max-w-7xl px-4 pb-8 text-xs lg:px-8">
        DinLabel es una marca de terceros.
      </p>
    </footer>
  );
}
```

- [ ] **Step 8: Wire the header and footer into the layout and remove the old headers**

In `src/app/layout.tsx`, import `SiteHeader` and `SiteFooter`, and change the `ThemeProvider` children to:

```tsx
          <SiteHeader />
          <div className="flex flex-1 flex-col">{children}</div>
          <SiteFooter />
```

In `src/app/etiquetas-digitales/page.tsx`:
- Delete the `<header>…</header>` element, the fragment, and the now-unused `Link` and `ModeToggle` imports.
- The page returns `<main className="flex flex-1 flex-col">` containing the `h1` and `<Configurator … />`.

In `src/app/page.tsx`, delete the `<div className="absolute top-4 right-4"><ModeToggle /></div>` block and the `ModeToggle` import.

In `src/components/configurator/configurator.tsx`, the left column's class string currently contains `lg:sticky lg:top-8 lg:h-[calc(100svh-4rem-3.6rem)]`. Replace that part with:

```
lg:sticky lg:top-[calc(var(--header-h)+2rem)] lg:h-[calc(100svh-var(--header-h)-4rem)]
```

- [ ] **Step 9: Run the e2e tests to verify they pass**

Run: `pnpm test:e2e`
Expected: PASS (the site specs and all configurator specs)

- [ ] **Step 10: Run the checks and commit**

```bash
pnpm test && pnpm lint && npx tsc --noEmit && pnpm format:check && pnpm build
git add -A src e2e components.json package.json pnpm-lock.yaml
git commit -m "feat: shared site header with navigation menu, phone sheet and footer

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Brand tokens, motion, illustrations and the `/etiquetas-laser` page

**Files:**
- Modify: `src/app/globals.css`
- Create: `src/components/site/sheet-diagram.tsx`
- Create: `src/components/site/roll-diagram.tsx`
- Create: `src/components/site/product-art.tsx`
- Create: `src/app/etiquetas-laser/page.tsx`
- Test: `e2e/site.spec.ts`

**Interfaces:**
- Consumes: `LaserFormat`, `LASER_FORMATS`, `labelRects`, `formatInches`, `LETTER_IN` (Task 1).
- Produces:
  - `<SheetDiagram format={LaserFormat} className? />`: each label has `data-testid="sheet-diagram-label"`, and the root has `data-testid="sheet-diagram"`.
  - `<RollDiagram widthIn heightIn className? />`: the root has `data-testid="roll-diagram"`.
  - `<ProductArt kind="printer" | "software" className? />`
  - Tailwind colours `brand`, `brand-2`, `brand-foreground`.
  - CSS classes `rise-in` (uses `--i` for the stagger), `reveal`, `label-pop` (uses `--delay`), `settle` (uses `--r-from`), and `lift`.

- [ ] **Step 1: Write the failing e2e test** (append to `e2e/site.spec.ts`)

```ts
test("the laser page previews all six formats", async ({ page }) => {
  await page.goto("/etiquetas-laser");
  await expect(
    page.getByRole("heading", { level: 1, name: /etiquetas láser/i }),
  ).toBeVisible();
  await expect(page.getByTestId("sheet-diagram")).toHaveCount(6);
  // 1 + 2 + 6 + 10 + 14 + 30
  await expect(page.getByTestId("sheet-diagram-label")).toHaveCount(63);
  await expect(
    page.getByRole("link", { name: /hojas láser en blanco/i }),
  ).toHaveAttribute("href", "/hojas-laser");
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm test:e2e e2e/site.spec.ts -g "laser page"`
Expected: FAIL (404)

- [ ] **Step 3: Add the brand tokens and motion CSS to `src/app/globals.css`**

Inside `@theme inline { … }`, add:

```css
  --color-brand: var(--brand);
  --color-brand-2: var(--brand-2);
  --color-brand-foreground: var(--brand-foreground);
```

Inside `:root { … }`, add:

```css
  --brand: oklch(0.72 0.18 42);
  --brand-2: oklch(0.85 0.15 80);
  --brand-foreground: oklch(0.99 0 0);
```

Inside the existing `.dark { … }` block, add:

```css
  --brand: oklch(0.75 0.16 45);
  --brand-2: oklch(0.83 0.14 80);
```

Append to the end of the file:

```css
/* ---- Motion (all disabled under prefers-reduced-motion) ---- */
@keyframes rise-in {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
}

@keyframes label-pop {
  from {
    opacity: 0;
    transform: scale(0.92);
  }
}

@keyframes settle {
  from {
    opacity: 0;
    transform: translateY(16px) rotate(var(--r-from, -8deg));
  }
}

@layer components {
  /* Entrance with stagger: style={{ "--i": n }} */
  .rise-in {
    animation: rise-in 600ms cubic-bezier(0.22, 1, 0.36, 1) both;
    animation-delay: calc(var(--i, 0) * 60ms);
  }

  /* SVG label entrance: style={{ "--delay": "40ms" }} */
  .label-pop {
    animation: label-pop 260ms cubic-bezier(0.22, 1, 0.36, 1) both;
    animation-delay: var(--delay, 0ms);
    transform-box: fill-box;
    transform-origin: center;
  }

  .settle {
    animation: settle 800ms cubic-bezier(0.22, 1, 0.36, 1) both;
    animation-delay: calc(var(--i, 0) * 90ms + 150ms);
  }

  /* Hover lift for cards */
  .lift {
    transition:
      transform 180ms ease,
      border-color 180ms ease,
      box-shadow 180ms ease;
  }
  .lift:hover {
    transform: translateY(-2px);
    border-color: color-mix(in oklch, var(--brand) 45%, var(--border));
    box-shadow: 0 8px 24px -12px color-mix(in oklch, var(--brand) 35%, transparent);
  }
  .lift:hover .lift-arrow {
    transform: translateX(4px);
  }
  .lift-arrow {
    transition: transform 180ms ease;
  }
}

/* Scroll reveal only where scroll-driven animations exist. */
@supports (animation-timeline: view()) {
  .reveal {
    animation: rise-in linear both;
    animation-timeline: view();
    animation-range: entry 0% cover 25%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rise-in,
  .label-pop,
  .settle,
  .reveal {
    animation: none !important;
  }
  .lift,
  .lift-arrow {
    transition: none !important;
  }
  .lift:hover,
  .lift:hover .lift-arrow {
    transform: none !important;
  }
}
```

- [ ] **Step 4: Write `SheetDiagram`**

```tsx
// src/components/site/sheet-diagram.tsx
import type { CSSProperties } from "react";
import {
  LETTER_IN,
  formatInches,
  labelRects,
  type LaserFormat,
} from "@/lib/laser/formats";
import { cn } from "@/lib/utils";

/** The whole sheet finishes popping in within ~400 ms. */
const MAX_STAGGER_MS = 300;

export function SheetDiagram({
  format,
  className,
}: {
  format: LaserFormat;
  className?: string;
}) {
  const rects = labelRects(format);
  const step = Math.min(40, MAX_STAGGER_MS / Math.max(1, rects.length - 1));
  return (
    <svg
      viewBox={`0 0 ${LETTER_IN.width} ${LETTER_IN.height}`}
      role="img"
      aria-label={`Hoja carta con ${format.perSheet} ${format.perSheet === 1 ? "etiqueta" : "etiquetas"} de ${formatInches(format.labelWidthIn)} × ${formatInches(format.labelHeightIn)} in`}
      data-testid="sheet-diagram"
      className={cn("h-auto w-full max-w-sm drop-shadow-sm", className)}
    >
      <rect
        width={LETTER_IN.width}
        height={LETTER_IN.height}
        className="fill-card stroke-border"
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
      />
      {/* Keyed by format so a change remounts and replays the animation. */}
      <g key={format.id}>
        {rects.map((r, i) => (
          <rect
            key={i}
            x={r.x}
            y={r.y}
            width={r.w}
            height={r.h}
            rx={format.cornerRadiusIn}
            className="label-pop fill-brand/10 stroke-brand"
            strokeWidth={1.25}
            vectorEffect="non-scaling-stroke"
            style={{ "--delay": `${Math.round(i * step)}ms` } as CSSProperties}
            data-testid="sheet-diagram-label"
          />
        ))}
      </g>
    </svg>
  );
}
```

- [ ] **Step 5: Write `RollDiagram`**

```tsx
// src/components/site/roll-diagram.tsx
import { formatInches } from "@/lib/laser/formats";
import { cn } from "@/lib/utils";

/** A thermal roll with its label strip unrolled to the right. */
export function RollDiagram({
  widthIn,
  heightIn,
  className,
}: {
  widthIn: number;
  heightIn: number;
  className?: string;
}) {
  // The strip is 64 units tall and represents the label width (4 in).
  const unit = 64 / widthIn;
  const labelLen = heightIn * unit;
  const gap = 4;
  const startX = 92;
  const labels: number[] = [];
  for (let x = startX + 6; x + labelLen <= 312; x += labelLen + gap) {
    labels.push(x);
  }
  return (
    <svg
      viewBox="0 0 320 180"
      role="img"
      aria-label={`Rollo de etiquetas de ${formatInches(widthIn)} × ${formatInches(heightIn)} in`}
      data-testid="roll-diagram"
      className={cn("h-auto w-full max-w-md", className)}
    >
      <rect
        x={startX}
        y={58}
        width={226}
        height={64}
        rx={3}
        className="fill-card stroke-border"
        strokeWidth={1.5}
      />
      {labels.map((x, i) => (
        <rect
          key={`${heightIn}-${i}`}
          x={x}
          y={62}
          width={labelLen}
          height={56}
          rx={4}
          className="label-pop fill-brand/10 stroke-brand"
          strokeWidth={1.5}
          style={{ "--delay": `${i * 60}ms` } as React.CSSProperties}
        />
      ))}
      <circle cx={64} cy={90} r={56} className="fill-card stroke-border" strokeWidth={1.5} />
      <circle cx={64} cy={90} r={46} className="fill-none stroke-border" strokeWidth={1} />
      <circle cx={64} cy={90} r={18} className="fill-muted stroke-border" strokeWidth={1.5} />
      <text
        x={startX + 6 + Math.min(labelLen, 220) / 2}
        y={150}
        textAnchor="middle"
        className="fill-muted-foreground text-[13px]"
      >
        {formatInches(widthIn)} × {formatInches(heightIn)} in
      </text>
    </svg>
  );
}
```

- [ ] **Step 6: Write `ProductArt`**

```tsx
// src/components/site/product-art.tsx
import { cn } from "@/lib/utils";

/** Line-art placeholders until real product photos exist. */
export function ProductArt({
  kind,
  className,
}: {
  kind: "printer" | "software";
  className?: string;
}) {
  if (kind === "printer") {
    return (
      <svg
        viewBox="0 0 240 200"
        role="img"
        aria-label="Impresora térmica compacta"
        className={cn("h-auto w-full max-w-xs", className)}
      >
        <rect x={30} y={60} width={180} height={110} rx={18} className="fill-card stroke-border" strokeWidth={2} />
        <rect x={60} y={40} width={120} height={30} rx={8} className="fill-muted stroke-border" strokeWidth={2} />
        <rect x={70} y={150} width={100} height={8} rx={4} className="fill-foreground/70" />
        <rect x={78} y={156} width={84} height={40} rx={4} className="settle fill-brand/15 stroke-brand" strokeWidth={2} />
        <circle cx={185} cy={85} r={6} className="fill-brand" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 240 200"
      role="img"
      aria-label="Software DinLabel"
      className={cn("h-auto w-full max-w-xs", className)}
    >
      <rect x={20} y={30} width={200} height={140} rx={12} className="fill-card stroke-border" strokeWidth={2} />
      <line x1={20} y1={54} x2={220} y2={54} className="stroke-border" strokeWidth={2} />
      <circle cx={36} cy={42} r={4} className="fill-brand" />
      <circle cx={50} cy={42} r={4} className="fill-brand-2" />
      <rect x={60} y={74} width={120} height={76} rx={8} className="settle fill-brand/10 stroke-brand" strokeWidth={2} />
      {[0, 6, 10, 18, 22, 30, 36, 40, 48, 54, 58, 66, 72, 78, 84, 90].map((x, i) => (
        <rect key={x} x={74 + x} y={88} width={i % 3 === 0 ? 4 : 2} height={36} className="fill-foreground/80" />
      ))}
      <rect x={74} y={130} width={60} height={6} rx={3} className="fill-muted-foreground/40" />
    </svg>
  );
}
```

- [ ] **Step 7: Write `/etiquetas-laser`**

```tsx
// src/app/etiquetas-laser/page.tsx
import type { Metadata } from "next";
import Link from "next/link";
import { SheetDiagram } from "@/components/site/sheet-diagram";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { LASER_FORMATS, formatInches } from "@/lib/laser/formats";

export const metadata: Metadata = {
  title: "Etiquetas láser personalizadas · EtiquetaYa",
  description:
    "Etiquetas de papel impresas en 6 formatos carta, en blanco y negro o a color. Ideales para códigos de barras y etiquetas de regalo.",
};

export default function EtiquetasLaserPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-12 px-4 py-12 lg:px-8 lg:py-20">
      <header className="max-w-2xl space-y-4">
        <Badge variant="secondary" className="rise-in">
          Próximamente
        </Badge>
        <h1
          className="rise-in text-4xl font-semibold tracking-tight text-balance sm:text-5xl"
          style={{ "--i": 1 } as React.CSSProperties}
        >
          Etiquetas láser personalizadas
        </h1>
        <p
          className="rise-in text-muted-foreground text-lg text-pretty"
          style={{ "--i": 2 } as React.CSSProperties}
        >
          Sube tu diseño y lo imprimimos en papel, en blanco y negro o a color.
          Ideales para códigos de barras, inventario y etiquetas de regalo.
        </p>
      </header>
      <ul className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6">
        {LASER_FORMATS.map((f) => (
          <li key={f.id} className="reveal space-y-2 text-center">
            <SheetDiagram format={f} />
            <p className="text-sm font-medium">{f.perSheet} por hoja</p>
            <p className="text-muted-foreground text-xs">
              {formatInches(f.labelWidthIn)} × {formatInches(f.labelHeightIn)}{" "}
              in
            </p>
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground">
        ¿Prefieres imprimirlas tú?{" "}
        <Link
          href="/hojas-laser"
          className={buttonVariants({ variant: "link", className: "px-0" })}
        >
          Ver hojas láser en blanco
        </Link>
      </p>
    </main>
  );
}
```

- [ ] **Step 8: Run the e2e tests to verify they pass**

Run: `pnpm test:e2e`
Expected: PASS

- [ ] **Step 9: Run the checks and commit**

```bash
pnpm test && pnpm lint && npx tsc --noEmit && pnpm format:check && pnpm build
git add -A src e2e
git commit -m "feat: brand tokens, CSS motion, sheet/roll illustrations and laser page

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Catalog product pages

**Files:**
- Create: `src/components/catalog/product-page.tsx`
- Create: `src/components/catalog/product-route.tsx`
- Create: `src/app/hojas-laser/page.tsx`
- Create: `src/app/rollos-termicos/page.tsx`
- Create: `src/app/impresoras/page.tsx`
- Create: `src/app/software/page.tsx`
- Test: `e2e/site.spec.ts`

**Interfaces:**
- Consumes:
  - from Task 2: `getProduct`, `findVariant`, `formatPrice`, `ProductSlug`, `Product`, `Variant`;
  - from Task 1: `findLaserFormat`;
  - from Task 5: `SheetDiagram`, `RollDiagram`, `ProductArt`;
  - `ChoiceGroup` from `src/components/configurator/choice-group.tsx`.
- Produces:
  - `type SearchParams = Record<string, string | string[] | undefined>`
  - `productMetadata(slug: ProductSlug): Metadata`
  - `<ProductRoute slug searchParams />`
  - `<ProductPage slug variantId? />`
  - test ids `product-price` and `variant-specs`

- [ ] **Step 1: Write the failing e2e tests** (append to `e2e/site.spec.ts`)

```ts
test("laser sheets: choosing a format updates the drawing and URL", async ({
  page,
}) => {
  await page.goto("/hojas-laser");
  await expect(page.getByTestId("sheet-diagram-label")).toHaveCount(1);
  await page.getByRole("button", { name: "30 por hoja", exact: true }).click();
  await expect(page).toHaveURL(/\/hojas-laser\?formato=30$/);
  await expect(page.getByTestId("sheet-diagram-label")).toHaveCount(30);
  await expect(page.getByTestId("variant-specs")).toContainText(
    "30 etiquetas de 2.63 × 1 in",
  );
});

test("laser sheets: the URL picks the format, unknown falls back", async ({
  page,
}) => {
  await page.goto("/hojas-laser?formato=14");
  await expect(page.getByTestId("sheet-diagram-label")).toHaveCount(14);
  await page.goto("/hojas-laser?formato=999");
  await expect(page.getByTestId("sheet-diagram-label")).toHaveCount(1);
});

for (const [path, name] of [
  ["/hojas-laser", "Hojas de etiquetas láser"],
  ["/rollos-termicos", "Rollos de etiquetas térmicas"],
  ["/impresoras", "Impresoras térmicas"],
  ["/software", "DinLabel"],
] as const) {
  test(`${path}: price placeholder and disabled cart`, async ({ page }) => {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { level: 1, name, exact: true }),
    ).toBeVisible();
    await expect(page.getByTestId("product-price")).toHaveText(
      "Precio por confirmar",
    );
    await expect(
      page.getByRole("button", { name: "Agregar al carrito · Próximamente" }),
    ).toBeDisabled();
  });
}

test("thermal rolls: choosing a size updates the URL", async ({ page }) => {
  await page.goto("/rollos-termicos");
  await page.getByRole("button", { name: "4 × 2 in", exact: true }).click();
  await expect(page).toHaveURL(/\?variante=4x2$/);
  await expect(page.getByTestId("roll-diagram")).toHaveAttribute(
    "aria-label",
    "Rollo de etiquetas de 4 × 2 in",
  );
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `pnpm test:e2e e2e/site.spec.ts`
Expected: the new tests FAIL (404)

- [ ] **Step 3: Write `ProductPage`**

```tsx
// src/components/catalog/product-page.tsx
"use client";

import { ArrowUpRightIcon, CheckIcon } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { ChoiceGroup } from "@/components/configurator/choice-group";
import { ProductArt } from "@/components/site/product-art";
import { RollDiagram } from "@/components/site/roll-diagram";
import { SheetDiagram } from "@/components/site/sheet-diagram";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  findVariant,
  formatPrice,
  getProduct,
  type Product,
  type ProductSlug,
  type Variant,
} from "@/lib/catalog/products";
import { findLaserFormat } from "@/lib/laser/formats";

function Artwork({ product, variant }: { product: Product; variant: Variant }) {
  if (product.art === "sheet") {
    const format = findLaserFormat(variant.laserFormatId ?? "");
    return format ? <SheetDiagram format={format} /> : null;
  }
  if (product.art === "roll" && variant.rollLabelIn) {
    return (
      <RollDiagram
        widthIn={variant.rollLabelIn.widthIn}
        heightIn={variant.rollLabelIn.heightIn}
      />
    );
  }
  return <ProductArt kind={product.art === "software" ? "software" : "printer"} />;
}

export function ProductPage({
  slug,
  variantId,
}: {
  slug: ProductSlug;
  variantId?: string;
}) {
  const product = getProduct(slug);
  const router = useRouter();
  const pathname = usePathname();
  const [selectedId, setSelectedId] = useState(
    () => findVariant(product, variantId).id,
  );
  const variant = findVariant(product, selectedId);

  const select = (id: string) => {
    setSelectedId(id);
    router.replace(
      `${pathname}?${product.variantParam}=${encodeURIComponent(id)}`,
      { scroll: false },
    );
  };

  return (
    <main className="mx-auto grid w-full max-w-6xl flex-1 gap-10 px-4 py-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:px-8 lg:py-16">
      <div className="bg-muted/30 flex min-h-72 items-center justify-center rounded-2xl border p-8 lg:sticky lg:top-[calc(var(--header-h)+2rem)] lg:self-start lg:p-12">
        <Artwork product={product} variant={variant} />
      </div>

      <div className="space-y-8">
        <header className="space-y-3">
          {product.brandNote ? (
            <Badge variant="secondary" className="rise-in">
              {product.brandNote}
            </Badge>
          ) : null}
          <h1
            className="rise-in text-4xl font-semibold tracking-tight text-balance"
            style={{ "--i": 1 } as React.CSSProperties}
          >
            {product.name}
          </h1>
          <p
            className="rise-in text-muted-foreground text-lg text-pretty"
            style={{ "--i": 2 } as React.CSSProperties}
          >
            {product.tagline}
          </p>
        </header>

        {product.variants.length > 1 ? (
          <ChoiceGroup
            title={product.variantTitle}
            options={product.variants.map((v) => ({ id: v.id, label: v.label }))}
            value={variant.id}
            onChange={select}
          />
        ) : null}

        <ul className="space-y-2 text-sm" data-testid="variant-specs">
          {variant.specs.map((spec) => (
            <li key={spec} className="flex gap-2">
              <CheckIcon className="text-brand mt-0.5 size-4 shrink-0" aria-hidden />
              {spec}
            </li>
          ))}
        </ul>

        <div className="space-y-4 rounded-xl border p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p
              className="text-3xl font-semibold tracking-tight tabular-nums"
              data-testid="product-price"
            >
              {formatPrice(variant.priceMxn)}
            </p>
            <p className="text-muted-foreground text-sm">
              {variant.sellingUnit}
              {variant.priceMxn !== null ? " · IVA incluido" : ""}
            </p>
          </div>
          <Button size="lg" className="w-full" disabled>
            Agregar al carrito · Próximamente
          </Button>
        </div>

        <section className="space-y-3">
          <p className="text-pretty">{product.description}</p>
          <h2 className="text-muted-foreground pt-2 text-xs font-semibold tracking-wide uppercase">
            Características
          </h2>
          <ul className="grid gap-2 text-sm sm:grid-cols-2">
            {product.highlights.map((h) => (
              <li key={h} className="flex gap-2">
                <span className="bg-brand mt-2 size-1.5 shrink-0 rounded-full" aria-hidden />
                {h}
              </li>
            ))}
          </ul>
        </section>

        {product.externalLink ? (
          <a
            href={product.externalLink.href}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: "outline" })}
          >
            {product.externalLink.label}
            <ArrowUpRightIcon aria-hidden />
          </a>
        ) : null}
      </div>
    </main>
  );
}
```

- [ ] **Step 4: Write `ProductRoute` and the four routes**

```tsx
// src/components/catalog/product-route.tsx
import type { Metadata } from "next";
import { getProduct, type ProductSlug } from "@/lib/catalog/products";
import { ProductPage } from "./product-page";

export type SearchParams = Record<string, string | string[] | undefined>;

export function productMetadata(slug: ProductSlug): Metadata {
  const product = getProduct(slug);
  return {
    title: `${product.name} · EtiquetaYa`,
    description: product.tagline,
  };
}

export async function ProductRoute({
  slug,
  searchParams,
}: {
  slug: ProductSlug;
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const raw = params[getProduct(slug).variantParam];
  return (
    <ProductPage
      slug={slug}
      variantId={typeof raw === "string" ? raw : undefined}
    />
  );
}
```

```tsx
// src/app/hojas-laser/page.tsx
import {
  ProductRoute,
  productMetadata,
  type SearchParams,
} from "@/components/catalog/product-route";

export const metadata = productMetadata("hojas-laser");

export default function HojasLaserPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return <ProductRoute slug="hojas-laser" searchParams={searchParams} />;
}
```

```tsx
// src/app/rollos-termicos/page.tsx
import {
  ProductRoute,
  productMetadata,
  type SearchParams,
} from "@/components/catalog/product-route";

export const metadata = productMetadata("rollos-termicos");

export default function RollosTermicosPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return <ProductRoute slug="rollos-termicos" searchParams={searchParams} />;
}
```

```tsx
// src/app/impresoras/page.tsx
import {
  ProductRoute,
  productMetadata,
  type SearchParams,
} from "@/components/catalog/product-route";

export const metadata = productMetadata("impresoras");

export default function ImpresorasPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return <ProductRoute slug="impresoras" searchParams={searchParams} />;
}
```

```tsx
// src/app/software/page.tsx
import {
  ProductRoute,
  productMetadata,
  type SearchParams,
} from "@/components/catalog/product-route";

export const metadata = productMetadata("software");

export default function SoftwarePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return <ProductRoute slug="software" searchParams={searchParams} />;
}
```

- [ ] **Step 5: Run the e2e tests to verify they pass**

Run: `pnpm test:e2e`
Expected: PASS

- [ ] **Step 6: Run the checks and commit**

```bash
pnpm test && pnpm lint && npx tsc --noEmit && pnpm format:check && pnpm build
git add -A src e2e
git commit -m "feat(catalog): product pages for laser sheets, rolls, printers and DinLabel

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Home page and docs

**Files:**
- Create: `src/components/site/hero-art.tsx`
- Rewrite: `src/app/page.tsx`
- Modify: `CLAUDE.md` (the "Repo layout" block, plus a routes note)
- Modify: `README.md` (routes, if the README lists them)
- Test: `e2e/site.spec.ts`

**Interfaces:**
- Consumes: `PRODUCTS`, `fromPrice`, `formatPrice` (Task 2); `NAV_GROUPS` (Task 4); `SheetDiagram`, `RollDiagram`, `ProductArt` (Task 5); `LASER_FORMATS` (Task 1).
- Produces: the home page, with the section id `productos`.

- [ ] **Step 1: Write the failing e2e test** (append to `e2e/site.spec.ts`)

```ts
const ROUTES = [
  "/etiquetas-digitales",
  "/etiquetas-laser",
  "/hojas-laser",
  "/rollos-termicos",
  "/impresoras",
  "/software",
];

test("home links to every page, and each page has a heading", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const main = page.getByRole("main");
  for (const path of ROUTES) {
    await expect(main.locator(`a[href="${path}"]`).first()).toBeVisible();
  }
  for (const path of ROUTES) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeAttached();
  }
});

test("Ver productos scrolls to the catalog", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Ver productos" }).click();
  await expect(page).toHaveURL(/#productos$/);
  await expect(page.locator("#productos")).toBeInViewport();
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `pnpm test:e2e e2e/site.spec.ts -g "home|Ver productos"`
Expected: FAIL (the home page has no catalog links and no `#productos`)

- [ ] **Step 3: Write `HeroArt`**

```tsx
// src/components/site/hero-art.tsx
import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

/** A stack of three labels that settles into place. */
export function HeroArt({
  className,
  gradientId = "hero-label",
}: {
  className?: string;
  /** Unique per instance on a page, so gradient ids never collide. */
  gradientId?: string;
}) {
  const cards = [
    { x: 40, y: 70, r: -9, from: "-18deg", fill: "fill-brand-2/40" },
    { x: 70, y: 46, r: 5, from: "14deg", fill: "fill-brand/25" },
  ];
  return (
    <svg
      viewBox="0 0 360 300"
      aria-hidden
      className={cn("h-auto w-full max-w-md", className)}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--brand)" />
          <stop offset="1" stopColor="var(--brand-2)" />
        </linearGradient>
      </defs>
      {cards.map((c, i) => (
        <g
          key={i}
          className="settle"
          style={{ "--i": i, "--r-from": c.from } as CSSProperties}
        >
          <rect
            x={c.x}
            y={c.y}
            width={240}
            height={160}
            rx={22}
            transform={`rotate(${c.r} ${c.x + 120} ${c.y + 80})`}
            className={cn(c.fill, "stroke-border")}
            strokeWidth={1.5}
          />
        </g>
      ))}
      <g
        className="settle"
        style={{ "--i": 2, "--r-from": "-6deg" } as CSSProperties}
      >
        <rect
          x={60}
          y={80}
          width={240}
          height={160}
          rx={22}
          fill={`url(#${gradientId})`}
        />
        <text
          x={180}
          y={160}
          textAnchor="middle"
          className="fill-white text-[34px] font-bold tracking-tight"
        >
          TU MARCA
        </text>
        <text
          x={180}
          y={192}
          textAnchor="middle"
          className="fill-white/90 text-[15px]"
        >
          Etiqueta personalizada
        </text>
      </g>
    </svg>
  );
}
```

- [ ] **Step 4: Write the home page**

```tsx
// src/app/page.tsx
import { ArrowRightIcon } from "lucide-react";
import type { CSSProperties } from "react";
import Link from "next/link";
import { HeroArt } from "@/components/site/hero-art";
import { ProductArt } from "@/components/site/product-art";
import { RollDiagram } from "@/components/site/roll-diagram";
import { SheetDiagram } from "@/components/site/sheet-diagram";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  PRODUCTS,
  formatPrice,
  fromPrice,
  type Product,
} from "@/lib/catalog/products";
import { findLaserFormat } from "@/lib/laser/formats";

const stagger = (i: number) => ({ "--i": i }) as CSSProperties;

function CatalogArt({ product }: { product: Product }) {
  if (product.art === "sheet")
    return <SheetDiagram format={findLaserFormat("10")!} className="max-w-28" />;
  if (product.art === "roll")
    return <RollDiagram widthIn={4} heightIn={2} className="max-w-48" />;
  return (
    <ProductArt
      kind={product.art === "software" ? "software" : "printer"}
      className="max-w-36"
    />
  );
}

const STEPS = [
  {
    title: "Sube tu diseño",
    text: "PDF, AI, PNG o SVG. Lo ves al instante sobre tu etiqueta.",
  },
  {
    title: "Elige opciones",
    text: "Material, acabado, forma, tamaño y cantidad, con precio en vivo.",
  },
  {
    title: "Recibe tus etiquetas",
    text: "Las imprimimos y cortamos en Monterrey.",
  },
];

export default function Home() {
  return (
    <main className="flex-1">
      {/* Hero */}
      <section className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-16 lg:grid-cols-[1.1fr_1fr] lg:px-8 lg:py-24">
        <div className="space-y-6">
          <p className="rise-in text-brand text-sm font-semibold tracking-wide uppercase">
            Hecho en Monterrey
          </p>
          <h1
            className="rise-in text-4xl font-semibold tracking-tight text-balance sm:text-6xl"
            style={stagger(1)}
          >
            Etiquetas para tu negocio, impresas en Monterrey
          </h1>
          <p
            className="rise-in text-muted-foreground max-w-xl text-lg text-pretty"
            style={stagger(2)}
          >
            Diseña etiquetas personalizadas con vista previa al instante, o
            consigue todo para imprimirlas tú mismo.
          </p>
          <div className="rise-in flex flex-wrap gap-3" style={stagger(3)}>
            <Link
              href="/etiquetas-digitales"
              className={buttonVariants({ size: "lg" })}
            >
              Diseña tus etiquetas
            </Link>
            <Link
              href="#productos"
              className={buttonVariants({ size: "lg", variant: "outline" })}
            >
              Ver productos
            </Link>
          </div>
        </div>
        <HeroArt className="mx-auto" />
      </section>

      {/* Custom labels */}
      <section className="mx-auto max-w-7xl space-y-6 px-4 py-12 lg:px-8">
        <h2 className="reveal text-2xl font-semibold tracking-tight">
          Etiquetas personalizadas
        </h2>
        <div className="grid gap-6 md:grid-cols-2">
          <Link
            href="/etiquetas-digitales"
            className="lift reveal group bg-card flex flex-col gap-6 rounded-2xl border p-6 sm:flex-row sm:items-center"
          >
            <HeroArt className="max-w-40 shrink-0" gradientId="hero-label-card" />
            <div className="space-y-2">
              <h3 className="text-xl font-semibold">Digitales</h3>
              <p className="text-muted-foreground text-sm text-pretty">
                Satín o BOPP, laminado, cualquier forma y tamaño, desde 40
                planillas.
              </p>
              <span className="text-brand inline-flex items-center gap-1 text-sm font-medium">
                Diseñar <ArrowRightIcon className="lift-arrow size-4" />
              </span>
            </div>
          </Link>
          <Link
            href="/etiquetas-laser"
            className="lift reveal group bg-card flex flex-col gap-6 rounded-2xl border p-6 sm:flex-row sm:items-center"
          >
            <SheetDiagram
              format={findLaserFormat("30")!}
              className="max-w-28 shrink-0"
            />
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <h3 className="text-xl font-semibold">Láser</h3>
                <Badge variant="secondary">Próximamente</Badge>
              </div>
              <p className="text-muted-foreground text-sm text-pretty">
                Papel, 6 formatos carta, blanco y negro o color. Ideal para
                códigos de barras y etiquetas de regalo.
              </p>
              <span className="text-brand inline-flex items-center gap-1 text-sm font-medium">
                Diseñar <ArrowRightIcon className="lift-arrow size-4" />
              </span>
            </div>
          </Link>
        </div>
      </section>

      {/* Catalog */}
      <section
        id="productos"
        className="mx-auto max-w-7xl scroll-mt-(--header-h) space-y-6 px-4 py-12 lg:px-8"
      >
        <h2 className="reveal text-2xl font-semibold tracking-tight">
          Para imprimir tú mismo
        </h2>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {PRODUCTS.map((product) => {
            const from = fromPrice(product);
            return (
              <Link
                key={product.slug}
                href={`/${product.slug}`}
                className="lift reveal group bg-card flex flex-col gap-4 rounded-2xl border p-5"
              >
                <div className="bg-muted/30 flex h-40 items-center justify-center rounded-xl">
                  <CatalogArt product={product} />
                </div>
                <div className="flex-1 space-y-1">
                  <h3 className="font-semibold">{product.name}</h3>
                  <p className="text-muted-foreground text-sm text-pretty">
                    {product.tagline}
                  </p>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">
                    {from !== null ? `Desde ${formatPrice(from)}` : ""}
                  </span>
                  <ArrowRightIcon className="lift-arrow text-brand size-4" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-7xl space-y-6 px-4 py-16 lg:px-8">
        <h2 className="reveal text-2xl font-semibold tracking-tight">
          Cómo funciona
        </h2>
        <ol className="grid gap-6 md:grid-cols-3">
          {STEPS.map((step, i) => (
            <li key={step.title} className="reveal space-y-2 rounded-2xl border p-6">
              <span className="bg-brand/10 text-brand inline-flex size-8 items-center justify-center rounded-full text-sm font-semibold">
                {i + 1}
              </span>
              <h3 className="font-semibold">{step.title}</h3>
              <p className="text-muted-foreground text-sm">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
```

- [ ] **Step 5: Update the docs**

In `CLAUDE.md`, replace the `## Repo layout` code block with:

```
src/app/            # App Router routes, layout, globals.css (Tailwind + theme tokens + motion)
  page.tsx                 # home
  etiquetas-digitales/     # custom digital label configurator (/configurador redirects here)
  etiquetas-laser/         # custom laser labels ("Próximamente" until the configurator ships)
  hojas-laser/ rollos-termicos/ impresoras/ software/   # catalog product pages
src/components/ui/  # shadcn-generated primitives (vendored)
src/components/site/       # header, footer, illustrations (sheet, roll, hero)
src/components/catalog/    # shared product page
src/components/configurator/  # digital configurator
src/lib/configurator/  # label catalog, sheet layout, pricing (pure, unit-tested)
src/lib/laser/      # US Letter laser sheet formats (single source of label sizes)
src/lib/catalog/    # catalog products, variants and prices (null = "Precio por confirmar")
src/lib/site.ts     # navigation groups and contact info
src/lib/fx/         # Banxico exchange rate (server-only)
.github/workflows/  # CI: install → lint → typecheck → format:check → unit tests → build → e2e
```

In `README.md`, replace any mention of `/configurador` with `/etiquetas-digitales`, and add one line listing the catalog routes.

- [ ] **Step 6: Run the e2e tests to verify they pass**

Run: `pnpm test:e2e`
Expected: PASS (all specs)

- [ ] **Step 7: Run the checks and commit**

```bash
pnpm test && pnpm lint && npx tsc --noEmit && pnpm format:check && pnpm build
git add -A src e2e CLAUDE.md README.md
git commit -m "feat: home page with custom labels, catalog and how-it-works sections

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
