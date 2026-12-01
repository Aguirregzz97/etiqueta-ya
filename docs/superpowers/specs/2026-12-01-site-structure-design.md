# Site structure, home page and catalog: design

**Date:** 2026-12-01
**Sub-project:** A of 2. Sub-project B, the custom laser label configurator, gets its own spec once the owner sends the sheet sizes and prices.

## Why

EtiquetaYa sells two kinds of things, and the site has to present both:

- **Etiquetas personalizadas** (the shop prints them):
  - *Digitales*: the existing configurator. Satín or BOPP, laminate, any shape and size, priced per 11×17 sheet.
  - *Láser*: paper labels on six fixed US Letter formats, black and white or colour. Cheap; good for barcodes and gift labels. This is sub-project B.
- **Para imprimir tú mismo** (the customer prints them):
  - blank laser sheets in the same six formats, in packs of 100 sheets;
  - blank thermal transfer rolls;
  - compact thermal printers;
  - DinLabel software (a third-party brand we resell; https://ctetiquetas.com).

Today the site has a placeholder home page and `/configurador`. This spec adds the site layout, the home page, the four catalog pages and the shared catalog data. There is no cart or payment yet.

## Routes

| Route | Content |
|---|---|
| `/` | Home |
| `/etiquetas-digitales` | The current configurator, moved. `/configurador` redirects here with a permanent (308) redirect in `next.config.ts`. |
| `/etiquetas-laser` | A "Próximamente" page until sub-project B ships. It shows the six formats drawn from `formats.ts` and links to `/hojas-laser`. |
| `/hojas-laser` | Blank laser sheets |
| `/rollos-termicos` | Blank thermal transfer rolls |
| `/impresoras` | Compact thermal printers |
| `/software` | DinLabel |

Each route sets its own `metadata` (title and description, es-MX).

## Layout

**Header**, in `src/app/layout.tsx`, shared by every page. It replaces the configurator page's own header.

- **Desktop (`md` and up):**
  - the "EtiquetaYa" wordmark on the left, linking to `/`;
  - two dropdown menus built from shadcn `navigation-menu`:
    - **Etiquetas personalizadas:** Digitales, Láser;
    - **Para imprimir tú mismo:** Hojas láser, Rollos térmicos, Impresoras, Software;
  - each menu item shows its name and a one-line description;
  - the existing `ModeToggle` on the right.
- **Phones:** a menu button opens a shadcn `sheet` from the right, listing both groups. Choosing a link closes it.
- The header is sticky with a translucent, blurred background.
- Install `navigation-menu` and `sheet` with `pnpm dlx shadcn@latest add`, per `CLAUDE.md`.
- The configurator's panel height currently subtracts a hardcoded `3.6rem` for its header. Replace that with a shared CSS variable, `--header-h`, set on the header.

**Footer**
- "EtiquetaYa · Monterrey, Nuevo León".
- Links to the six pages.
- A contact line, filled from `src/lib/site.ts`, which holds `CONTACT = { email: null, whatsapp: null }`. A null value is simply not shown.
- The note "DinLabel es una marca de terceros."

## Home page

1. **Hero**
   - Headline: "Etiquetas para tu negocio, impresas en Monterrey".
   - One-line pitch.
   - Buttons: **Diseña tus etiquetas** (goes to `/etiquetas-digitales`) and **Ver productos** (scrolls to section 3).
   - Beside the text: an illustration of a small stack of labels in the accent colour.
2. **Etiquetas personalizadas:** two large cards, each with an illustration, a pitch and a "Diseñar" button.
   - **Digitales:** "Satín o BOPP, laminado, cualquier forma y tamaño, desde 40 planillas."
   - **Láser:** "Papel, 6 formatos carta, blanco y negro o color. Ideal para códigos de barras y etiquetas de regalo." Its badge reads "Próximamente" until B ships.
3. **Para imprimir tú mismo:** four cards for hojas láser, rollos térmicos, impresoras and software.
   - Each card shows the name, a pitch, "desde $X" and an arrow link to its page.
   - "Desde" is the cheapest known price among that product's variants. It is left out when no price is known.
4. **Cómo funciona** (custom labels): three steps, *Sube tu diseño → Elige opciones → Recibe tus etiquetas*.

## Laser formats: `src/lib/laser/formats.ts`

This is the single source of truth for the six layouts, used by `/hojas-laser`, `/etiquetas-laser` and, later, sub-project B.

```ts
interface LaserFormat {
  id: "1" | "2" | "6" | "10" | "14" | "30";  // labels per sheet, used in URLs
  perSheet: number;
  cols: number;
  rows: number;
  labelWidthIn: number;
  labelHeightIn: number;
  marginTopIn: number;    // sheet edge → first row
  marginLeftIn: number;   // sheet edge → first column
  gapXIn: number;         // between columns
  gapYIn: number;         // between rows
  cornerRadiusIn: number; // 0 = square corners
  reference?: string;     // e.g. "Avery 5160"
}
export const LETTER_IN = { width: 8.5, height: 11 } as const;
export const LASER_FORMATS: readonly LaserFormat[];
```

**Provisional values**, the standard Avery layouts. The owner will confirm them against his own sheets.

| id | Grid (cols × rows) | Label (in) | Top / left margin | Gap X / Y | Radius | Reference |
|---|---|---|---|---|---|---|
| 1 | 1 × 1 | 8.5 × 11 | 0 / 0 | 0 / 0 | 0 | Avery 5165 |
| 2 | 1 × 2 | 8.5 × 5.5 | 0 / 0 | 0 / 0 | 0 | Avery 5126 |
| 6 | 2 × 3 | 4 × 3.3333 | 0.5 / 0.15625 | 0.1875 / 0 | 0.125 | Avery 5164 |
| 10 | 2 × 5 | 4 × 2 | 0.5 / 0.15625 | 0.1875 / 0 | 0.125 | Avery 5163 |
| 14 | 2 × 7 | 4 × 1.3333 | 0.8333 / 0.15625 | 0.1875 / 0 | 0.125 | Avery 5162 |
| 30 | 3 × 10 | 2.625 × 1 | 0.5 / 0.1875 | 0.125 / 0 | 0.0625 | Avery 5160 |

The file carries a `// TODO(owner): confirm against our sheets` comment. It is the one place to change sizes.

## Catalog: `src/lib/catalog/products.ts`

```ts
type ProductSlug = "hojas-laser" | "rollos-termicos" | "impresoras" | "software";
interface Variant {
  id: string;            // unique within the product; used in ?variante= / ?formato=
  label: string;         // chip text, e.g. "10 por hoja", "4 × 6 in"
  specs: string[];       // e.g. ["10 etiquetas de 4 × 2 in", "Hoja carta", "Esquinas redondeadas"]
  sellingUnit: string;   // e.g. "Paquete de 100 hojas", "Rollo de 500 etiquetas"
  priceMxn: number | null; // IVA included; null = "Precio por confirmar"
  laserFormatId?: LaserFormat["id"];
}
interface Product {
  slug: ProductSlug;
  name: string;
  tagline: string;
  description: string;
  highlights: string[];
  variants: Variant[];   // at least one
  variantParam: "formato" | "variante";
  brandNote?: string;    // DinLabel: "Marca de terceros"
  externalLink?: { label: string; href: string }; // DinLabel demo
}
```

**Contents**
- **hojas-laser:** six variants, one per laser format, each a "Paquete de 100 hojas". The specs come from `formats.ts`.
- **rollos-termicos:** 4×6, 4×4, 4×2 and 4×1 in; each a "Rollo de 500 etiquetas"; "Para impresoras térmicas de transferencia de hasta 4 in".
- **impresoras:** one placeholder variant, "Impresora térmica compacta" ("Imprime etiquetas de hasta 4 in de ancho"), until the owner names the models.
- **software:** one variant, "Licencia DinLabel".
  - Highlights: barcodes (EAN-13, EAN-8, UPC-E, Code 39) and 2D codes (QR, DataMatrix); data from Excel, CSV or text; works with laser and thermal transfer printers; Windows 7 to 11.
  - `externalLink`: "Descargar demo" pointing to https://ctetiquetas.com.
  - `brandNote` is set.

All `priceMxn` values start as `null` until the owner sends prices.

**Helpers**, pure and unit-tested:
- `fromPrice(product): number | null`: the cheapest non-null price.
- `formatPrice(priceMxn): string`: "$1,234.00" or "Precio por confirmar".
- `findVariant(product, id): Variant`: falls back to the first variant.

## Product page

Each of the four routes renders one shared `ProductPage`.

**Two columns on desktop, stacked on phones.**
- **Left: an illustration generated from the data.**
  - **Laser sheets:** `SheetDiagram`, an SVG of the Letter sheet at scale with every label drawn with its corner radius. It is exported for reuse by B and by `/etiquetas-laser`.
  - **Rolls:** `RollDiagram`, an SVG of a roll with the label size printed on the unrolled part.
  - **Printers and software:** a simple line-art placeholder.
- **Right:**
  - name and tagline;
  - variant chips, using the existing `ChoiceGroup` pattern;
  - the specs list;
  - the selling unit;
  - the price;
  - a disabled button, "Agregar al carrito · Próximamente";
  - the highlights;
  - the brand note and external link, when present.

**The selected variant lives in the URL** (`?formato=10` or `?variante=4x6`), so a specific variant can be linked. An unknown value falls back to the first variant. Changing it uses `router.replace` without scrolling.

## Visual style and motion

**Style**
- Clean and modern: generous white space; Geist; large, tight headings; 1 px borders instead of heavy shadows. Light and dark mode both work.
- **One accent colour:** the warm orange of the sample label (`#ff7a45` → `#ffc24b`), added to `globals.css` as an `--accent-brand` token, with a dark-mode variant. It is used for primary highlights, illustrations and hover states, not for large backgrounds.
- **Illustrations:** inline SVG line art in the same stroke weight, with no stock photos.

**Motion:** CSS only, using `tw-animate-css` (already installed) plus plain CSS. No new dependency.
- **Hero:**
  - the headline, pitch and buttons fade and rise in a stagger of about 60 ms each;
  - the label-stack illustration settles in with a slight rotation.
- **Scroll reveal:**
  - sections and cards fade up as they enter the viewport, using `animation-timeline: view()`;
  - the rule is wrapped in `@supports (animation-timeline: view())`, so browsers without support show the content statically.
- **Cards:** on hover they lift by 2 px, the border tints toward the accent, and the arrow moves 4 px. The transition takes 150–200 ms.
- **`SheetDiagram`:** when the format changes, the labels scale in from 0.92 with opacity, in a stagger capped so that the whole sheet finishes within about 400 ms.
- **Menus:** they use the built-in enter and exit transitions of the shadcn components.
- **Reduced motion:** every animation is disabled under `prefers-reduced-motion: reduce`.

## Testing

**Unit (Vitest)**
- `formats.test.ts`:
  - for each format, `cols × rows = perSheet`;
  - labels plus margins and gaps fit within 8.5 × 11;
  - ids are unique.
- `products.test.ts`:
  - variant ids are unique within each product;
  - every hojas-laser variant points to an existing format;
  - `fromPrice` ignores nulls and returns null when every price is null;
  - `formatPrice(null)` returns "Precio por confirmar";
  - `findVariant` falls back to the first variant.

**E2E (Playwright)**
- The home page links reach all six routes, and each has an `h1`.
- `/configurador` redirects to `/etiquetas-digitales`. The existing configurator specs point at the new route.
- On `/hojas-laser`, choosing "30 por hoja" updates `?formato=30` and draws 30 labels in the diagram.
- At phone width, the menu opens and navigates to a catalog page.
- The "Agregar al carrito" button is disabled.

## Out of scope

- Sub-project B: the custom laser configurator and its pricing.
- Cart, checkout and payments.
- Real product photos.
- Contact details. They stay null until the owner provides them.
- Real prices and printer models.
