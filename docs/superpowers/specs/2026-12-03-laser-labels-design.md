# Laser labels: formats, prices and the laser label designer — Design

## Goal

Make the laser line real:

1. **Tienda**: blank adhesive laser sheets (`/hojas-laser`) with the owner's
   best-selling formats and real prices.
2. **Etiqueta láser** (`/etiquetas-laser`): a designer where a customer uploads
   their design, picks one of the formats, chooses black-and-white or color and
   a quantity, and adds it to the cart. Because laser labels only come in fixed
   sizes, the page makes it obvious what proportion the design should have and
   what will happen if it doesn't match.

Fabric ("tela") labels, two-sided printing and the other 13 tooled formats are
out of scope.

## Source data

Owner's 2026 price lists (Grupo Empresarial CT), adhesive laser only:
"Etiq. Laser adhesiva en Bco", "Et Laser adhesiva Maquila" (black and white),
"Et Laser adhesiva Maquila a Colores". Prices are **USD per 1,000 labels**
("Dlls/M"), before IVA. Minimums: blank 250 sheets; printed "1 millar".

## Formats (decided: the owner's 5 best sellers)

Replaces the 6 formats in `src/lib/laser/formats.ts`. Dimensions are the
price-list tables' (the owner's email swaps 2537/2539; the tables are taken as
correct). Ids stay "labels per sheet" (used in `?formato=`).

| id | Model | Label (W × H in) | Grid (across × down) | Per sheet |
| --- | --- | --- | --- | --- |
| `1` | 2537 | 8½ × 11 (carta) | 1 × 1 | 1 |
| `2` | 2539 | 8½ × 5½ (media carta) | 1 × 2 | 2 |
| `30` | 0530 | 2⅝ × 1 | 3 × 10 | 30 |
| `50` | 5030 | 1½ × 1 | 5 × 10 | 50 |
| `80` | 2538 | 1¾ × ½ | 4 × 20 | 80 |

Sheet margins and gaps are not in the lists: `30` and `80` use the matching
Avery layouts (5160, 5167); `1` and `2` have no margins; `50` is centered with
no gap. Marked `TODO(owner)` as today.

## Prices

Per format, the three list prices in USD per 1,000 labels, verbatim:

| id | Blank | B/N | Color |
| --- | --- | --- | --- |
| `1` | 124.07 | 351.00 | 567.00 |
| `2` | 62.04 | 175.67 | 283.63 |
| `30` | 4.14 | 11.71 | 18.91 |
| `50` | 2.48 | 7.03 | 11.35 |
| `80` | 1.55 | 4.39 | 7.09 |

- **Sheet price (USD)** = list price × perSheet / 1000.
- **Sale price** = USD ÷ (1 − 0.08 agent commission) × live Banxico rate ×
  (1 + 0.02 FX buffer), then + 16% IVA — the same constants and rounding
  (`round2` per line) as the digital labels (`AGENT_COMMISSION`, `FX_BUFFER`,
  `IVA_RATE`, `FALLBACK_MXN_PER_USD`).
- Indicative at 19.75 MXN/USD: blank ≈ $3.16 per sheet; printed ≈ $8.90 (B/N)
  or $14.40 (color) per sheet, IVA included.

### Blank sheets (Tienda, `/hojas-laser`)

- Variants = the 5 formats; selling unit "Paquete de 250 hojas"; quantity =
  number of packs (existing cart quantity).
- Catalog `Variant` gains optional `priceUsd` (per selling unit, before
  commission/FX/IVA). When set, the catalog kind prices it with the live rate
  via `PriceContext.mxnPerUsd`; `priceMxn` stays for fixed-MXN products.
  Product pages and `ShopCard` show "Desde $X" from the live price.

### Printed labels (designer)

- The customer types how many labels; sheets = ceil(labels / perSheet).
- **Minimum (provisional, `TODO(owner)`)**: min(1,000 labels, 100 sheets) —
  i.e. 1,000 labels for small formats, 100 sheets for carta/media carta. One
  constant; the owner must confirm.
- Delivered labels = sheets × perSheet ("Te entregamos N etiquetas en M hojas").
- Single-sided only.

## Designer (`/etiquetas-laser`) — approach C

Replaces today's "Próximamente" formats page. Layout like the digital
configurator: preview left (sticky on desktop), steps right; price card with
"Agregar al carrito".

1. **Tu diseño** — upload with the existing design-file pipeline
   (`uploadDesignFile`, `loadDesign`; PDF, PNG, JPG, SVG, AI, CDR).
2. **Elige tu etiqueta** — a card per format: size, "N por hoja", and the
   label shape. With a measurable design, each card previews it in that shape
   (current fit mode) and gets a badge:
   - "✓ Encaja mejor" on the closest proportion (ties → first in list);
   - otherwise "Quedan bordes" (fit) or "Se recorta" (fill).
   Under the selected format: "Lo ideal es un diseño de W × H in (proporción
   A : B)" and **template downloads** (PDF and PNG of the exact label size with
   a safe-area guide), plus a plain sentence about the mismatch (e.g. "Tu
   archivo es cuadrado: quedarán bordes a los lados" / "se recortará arriba y
   abajo") and a choice **"Completo, con bordes"** (default, `contain`) /
   **"Llenar y recortar"** (`cover`). Within 3% of the target ratio: "✓ Tu
   diseño tiene la proporción correcta" and no choice shown.
   - Unmeasurable designs (CDR, AI without PDF, unreadable): no badges; note
     "No podemos medir tu archivo; revisa que mida W × H in".
3. **Impresión** — "Blanco y negro" / "A color", each with its price per sheet.
4. **Cantidad** — number of labels, minimum applied, delivered count shown.
5. **Price card** — subtotal, IVA, total, unit price, "Agregar al carrito".

Preview: the selected label with the design in the chosen fit mode; a "Ver
hoja" toggle shows the whole letter sheet (`SheetDiagram`) with the design in
every position. `?formato=<id>` preselects a format.

## Cart, checkout and orders

- New cart kind **`laser-label`** (`ITEM_KINDS`), config:
  `{ formatId, print: "bw" | "color", fit: "contain" | "cover", labels,
  design: DesignFileRef }`. `newSchema` requires a `designFileId` design (as
  digital labels). Price via `PriceContext` (live rate). `describe`: title
  "Etiquetas láser personalizadas", details e.g. "1½ × 1 in · 50 por hoja",
  "Blanco y negro · Completo", "1,000 etiquetas (20 hojas)", image = label
  shape with the design thumbnail (as digital labels).
- Checkout, order lines, shop email (design link), admin panel, "Mis pedidos"
  and "Pedir de nuevo" work through the kind registry: reorder of a
  `laser-label` line opens `/etiquetas-laser?pedido=<id>&linea=<n>` with the
  saved settings and design (same loader as digital labels).
- Cart "Editar" reopens `/etiquetas-laser?editar=<lineId>`.
- A line whose `formatId` no longer exists shows "Este formato ya no está
  disponible" and can only be removed.

## Site copy

- Homepage láser card: drop "Próximamente"; text "En hojas tamaño carta, en 5
  tamaños estándar. A color o blanco y negro."; button "Crear etiqueta láser"
  → `/etiquetas-laser`. Comparison table: "5 tamaños estándar en hoja carta",
  no "Próximamente".
- Navbar: remove the "Pronto" tag from "Etiqueta láser".

## Testing

- Unit: per-sheet USD from list prices; sale price (commission, buffer, IVA,
  rounding); sheets rounding; the minimum for each format; pack price; fit
  logic (best-match ranking for square / wide / tall designs, bordes/recorte
  messages, within-3% "correct", unmeasurable); `laser-label` kind (schema,
  price, describe, retired format).
- e2e (local, uploads need the staging Blob token): upload → badges → pick
  format → color → quantity → add to cart; cart "Editar" reopens it;
  `/hojas-laser` shows prices and adds a pack; "Pedir de nuevo" opens the
  laser designer.
- Screenshots of the designer at 1280 and 390 px, light and dark.

## Out of scope

Fabric labels; two-sided printing; the other 13 formats; PDF quotes; owner's
sheet margins/gaps (provisional until provided).
