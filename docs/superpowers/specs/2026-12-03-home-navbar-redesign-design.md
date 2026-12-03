# Homepage, navbar and Tienda redesign — Design

## Goal

Someone who knows nothing about labels lands on the site and, within a few
seconds, understands what they can do: upload their own design and get
labels printed, either as a **digital label** (the premium, resistant option)
or a **laser label** (the cheaper option, coming soon). Standalone products
(blank sheets, printers, rolls and ribbons, DinLabel) live in a separate
**Tienda**. The look is modern and clean, in the "D · Confianza" palette.

## Decisions

- **"D · Confianza" becomes the real theme.** Today it exists only in the dev
  palette switcher; production still uses the original orange.
- **Flat navbar**: "Etiqueta digital", "Etiqueta láser", "Tienda" and a
  "Crear etiqueta" button. No dropdowns.
- **Homepage hero "A · two clear paths"**: the headline says what you can do;
  the two label types sit side by side in the hero, each with one button.
- **Laser stays visible as "Próximamente · Más económica"** so visitors know
  a cheaper option is coming; its button goes to the existing formats page.
- **Tienda** is a new page for standalone products; **ribbons** are added as
  a placeholder product. Product details stay as they are until the owner
  provides them; nothing is invented.
- No "desde $X" prices on the homepage: label prices depend on size and
  quantity; the copy says the price is shown instantly.

## Theme

- `src/app/globals.css`: `:root` and `.dark` take the Confianza values that
  `src/components/dev/theme-palettes.ts` produces today:
  - neutrals from `neutrals(258, 0.012)` (light and dark sets);
  - light overrides: `primary oklch(0.5 0.2 265)`, `primary-foreground
    oklch(0.99 0 0)`, `ring oklch(0.6 0.16 265)`, `brand oklch(0.58 0.2
    265)`, `brand-2 oklch(0.74 0.13 225)`, `brand-ink oklch(0.48 0.2 265)`;
  - dark overrides: `primary oklch(0.66 0.17 265)`, `primary-foreground
    oklch(0.2 0.024 258)`, `ring oklch(0.62 0.15 265)`, `brand oklch(0.7 0.15
    265)`, `brand-2 oklch(0.78 0.11 225)`, `brand-ink oklch(0.78 0.12 265)`.
  Tokens the palette doesn't set (destructive, charts, sidebar, radius) stay
  as they are.
- Delete `src/components/dev/theme-lab.tsx`, `theme-palettes.ts` and the
  `<ThemeLab />` render in `src/app/layout.tsx` (and any `data-palette`
  CSS it relies on).
- Artwork already reads `--brand`/`--brand-2`, so it turns blue on its own;
  anything with a hard-coded orange is switched to the tokens.
- Emails already use the Confianza hex colors; no change.

## Navbar (`src/components/site/site-header.tsx`, `src/lib/site.ts`)

`NAV_GROUPS` becomes a flat `NAV_LINKS`:

| Label | href | Description (phone menu) | Tag |
| --- | --- | --- | --- |
| Etiqueta digital | `/etiquetas-digitales` | Cualquier forma y tamaño, resistente. | — |
| Etiqueta láser | `/etiquetas-laser` | Más económica, en hojas carta. | Pronto |
| Tienda | `/tienda` | Hojas, impresoras, rollos, ribbons y DinLabel. | — |

- **Desktop** (one row): logo · the three links (active one highlighted; the
  laser link shows a small "Pronto" tag) · spacer · cart · account · light/dark
  toggle · primary button **"Crear etiqueta"** → `/etiquetas-digitales`.
- **Phone**: logo · cart · account · ☰. The sheet lists the three links with
  their descriptions and tag, then a full-width "Crear etiqueta" button, then
  the light/dark toggle.
- The old dropdown (`NavigationMenu`) is no longer used by the header.

## Homepage (`src/app/page.tsx`)

Top to bottom, as in the approved mockup:

1. **Hero.** Eyebrow "Impresas en Monterrey"; H1 "Tus etiquetas, con tu
   diseño"; lead "Sube tu archivo, elige cómo la quieres y nosotros la
   imprimimos. Ves el resultado y el precio al instante." Two cards:
   - **Etiqueta digital** (highlighted card): label art; tag "La más
     resistente"; "Cualquier forma y tamaño, en papel satinado o plástico
     resistente al agua."; "✓ Ideal para productos: frascos, botellas, cajas,
     cosméticos"; button "Crear etiqueta digital" → `/etiquetas-digitales`.
   - **Etiqueta láser**: sheet art; tag "Próximamente · Más económica"; "En
     hojas tamaño carta, en 6 tamaños estándar. A color o blanco y negro.";
     "✓ Ideal para precios, códigos de barras y regalos"; outline button "Ver
     formatos" → `/etiquetas-laser`.
   Side by side from `md`, stacked on phones (digital first).
2. **Cómo funciona** (tinted band). Eyebrow "Así de fácil"; three numbered
   steps: "Sube tu diseño" (PDF, PNG, JPG, SVG o AI. Lo ves sobre tu etiqueta
   al momento.), "Elige tamaño y cantidad" (Forma, material y acabado, con el
   precio en vivo.), "Paga y recoge" (Pagas en línea, las imprimimos y te
   avisamos cuando estén listas.).
3. **¿Cuál elijo?** H2 "Digital o láser"; rule of thumb "Si tu etiqueta va en
   un producto que vendes, elige digital. Si buscas lo más económico para uso
   diario, láser."; comparison table (Material · Forma y tamaño · Resistencia ·
   Ideal para · Precio) with the mockup's text; the laser column header shows
   "Próximamente". On phones the table scrolls horizontally inside its own
   container.
4. **Tienda** (tinted band). Eyebrow "Tienda"; H2 "Para imprimir tú mismo";
   "Todo para imprimir etiquetas en tu negocio."; "Ver tienda" → `/tienda`;
   one card per Tienda product (shared component with `/tienda`, compact).
5. **Trust strip.** Four items with icons: "Hecho en Monterrey" (Imprimimos y
   cortamos aquí.), "Vista previa al instante" (Ves tu etiqueta antes de
   pagar.), "Pago seguro" (Con tarjeta, procesado por Stripe.), "Te ayudamos"
   (¿Dudas con tu diseño? Escríbenos.).

The existing `rise-in` / `reveal` / `lift` animations are kept.

## Tienda

- **`/tienda`** (new): H1 "Tienda", lead "Todo para imprimir etiquetas en tu
  negocio.", and a grid of product cards (art, name, tagline, "Desde $X" or
  "Precio por confirmar", link to the product page). Order: hojas láser,
  rollos térmicos, ribbons, impresoras, software.
- **Ribbons** (new catalog product, `src/lib/catalog/products.ts`):
  slug `ribbons`, name "Ribbons para impresoras térmicas", tagline "Cinta de
  transferencia térmica para imprimir en rollos de etiquetas.", one variant
  `estandar` labelled "Ribbon" with `priceMxn: null` and specs that say the
  details are pending ("Medidas y tipo por confirmar"). Art reuses the roll
  art. Page `src/app/ribbons/page.tsx` via the existing `ProductRoute`.
  Adding a slug changes `PRODUCT_SLUGS`; cart lines for existing slugs are
  unaffected.

## Footer (`src/components/site/site-footer.tsx`)

Columns: "EtiquetaYa" (Monterrey, Nuevo León) · "Crea tu etiqueta" (Etiqueta
digital, Etiqueta láser) · "Tienda" (the five products) · "Mi cuenta" (Mis
pedidos → `/cuenta#pedidos`). DinLabel trademark line stays.

## Testing

- Update `e2e/site.spec.ts` (and any spec that clicks the old dropdowns) for
  the flat navbar.
- New e2e: each navbar link and "Crear etiqueta" reach the right page on
  desktop and phone (sheet menu); the hero buttons go to
  `/etiquetas-digitales` and `/etiquetas-laser`; `/tienda` lists the five
  products and `/ribbons` opens.
- Unit: catalog still validates with the new product (existing catalog
  tests); `NAV_LINKS` hrefs are unique.
- Manual: screenshots of the homepage, navbar (desktop + phone menu) and
  `/tienda` in light and dark.

## Out of scope

Real details and prices for Tienda products; ordering laser labels; redesign
of other pages beyond the new colors and navbar; a homepage upload drop zone;
use-case tiles.
