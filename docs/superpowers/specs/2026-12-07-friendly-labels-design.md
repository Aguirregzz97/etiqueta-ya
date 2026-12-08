# Friendlier site for people who don't know labels

## Goal

A visitor who knows nothing about labels can tell, without reading much:

- that a label for something they sell (salsa, food, fridge or freezer,
  cosmetics, candles, bottles) is the **product label**, cut to any shape
  from a big sheet;
- that a label for barcodes, QR codes, gift tags ("De: / Para:"), the
  office, prices or envelopes is the **letter-sheet label**, the kind a
  normal laser printer prints;
- in the Tienda, which printer they have or need: the one at home or the
  office (laser, toner) or a label printer (rolls).

The site stops naming things by technology ("digital", "láser",
"térmica") and names them by what they're for.

## Names and addresses

| Today                         | New name                                    | New address                 |
| ----------------------------- | ------------------------------------------- | --------------------------- |
| Etiqueta digital              | **Etiquetas para productos**                | `/etiquetas-para-productos` |
| Etiqueta láser                | **Etiquetas en hoja carta**                 | `/etiquetas-en-hoja`        |
| Térmica (Tienda groups, copy) | **Impresora de etiquetas** and its rollos   | product pages unchanged     |

- `/etiquetas-digitales` and `/etiquetas-laser` redirect permanently (308)
  to the new addresses, keeping the query string, so `?editar=<lineId>` and
  `?pedido=<id>&linea=<n>` links in carts, emails and bookmarks keep
  working. `/configurador` redirects straight to `/etiquetas-para-productos`.
- Every path the site builds uses the new addresses: `KIND_EDIT_PATH`,
  `getReorderLine` links ("Pedir de nuevo"), the menu, home and Tienda links.
- The new names show everywhere customers or staff read them: header menu
  and "Crear etiqueta", home, both label pages, Tienda, cart, `/pedido/[id]`,
  customer and shop emails, "Mis pedidos", the admin panel and Ajustes.
  In the admin panel and Ajustes the staff hint stays: "Etiquetas para
  productos (digital)", "Etiquetas en hoja carta (láser)".
- New cart lines get the new titles ("Etiquetas para productos",
  "Etiquetas en hoja carta"). Paid orders keep the title frozen on their
  `order_line`; history isn't rewritten.
- Unchanged: code identifiers, the `digital-label` / `laser-label` kinds,
  settings keys (`digital`, `laser`), database values, prices.

## One source for the wording

New `src/lib/label-kinds.ts` (pure, unit-tested) describes each custom
label once:

```ts
interface LabelKindInfo {
  kind: LabelKind; // "digital" | "laser" (existing type in site.ts)
  name: string; // "Etiquetas para productos"
  href: string; // "/etiquetas-para-productos"
  cta: string; // "Crear etiqueta para producto"
  tag: string; // "Resiste agua, refri y congelador" | "La más económica"
  promise: string; // one sentence under the page title
  uses: { label: string; icon: LucideIcon }[];
  how: string; // one line: how it's made
  steps: { title: string; text: string }[]; // exactly 3
}
```

- **Para productos** — tag "Resiste agua, refri y congelador"; promise
  "Resisten agua, refrigerador, congelador y aceite, en la forma y tamaño
  exactos de tu producto."; uses: Salsas, Alimentos, Refri y congelador,
  Cosméticos, Velas, Botellas y frascos; how "Se imprimen en una hoja grande
  y una cortadora recorta cada una a tu forma."; steps: Sube tu diseño (De
  Canva, Illustrator o una foto) · Lo imprimimos en hoja grande (Muchas
  etiquetas por hoja, a todo color) · Una cortadora las recorta (A tu forma
  exacta, listas para despegar).
- **En hoja carta** — tag "La más económica"; promise "La más económica:
  hojas tamaño carta ya precortadas, como las que usa la impresora de tu
  oficina."; uses: Códigos de barras, QR, Regalos "De: / Para:", Oficina y
  archivo, Precios, Sobres; how "Hojas tamaño carta ya precortadas,
  impresas en una impresora láser como la de tu oficina."; steps: Sube tu
  diseño · Elige cuántas por hoja (De 1 a 84 etiquetas por hoja) · Las
  imprimimos en hoja carta (A color o en blanco y negro).

`NAV_LINKS` / `CREATE_LABEL_OPTIONS` in `src/lib/site.ts` take name, href
and a short description from it. The Tienda's two paths live in
`src/lib/catalog/groups.ts` (titles, texts, "¿Cuál tengo?" hint).

## Home page (top to bottom)

1. **Hero "¿Para qué es tu etiqueta?"** — subtitle "Elige por lo que vas a
   etiquetar. Nosotros las imprimimos y te las enviamos." Two cards side by
   side (stacked on phones), one per kind: tag, name, one-line summary, uses
   as chips with lucide icons, a small drawing (the planilla with cut lines
   for productos, the letter sheet for en hoja), the "how" line on a muted
   strip, and the CTA (solid for productos, outline for en hoja). The
   current `CutSheet` hero art moves into the productos card (smaller, still
   animates its cut lines once). The Monterrey/shipping line stays under the
   cards.
2. **"¿Cuál es la diferencia?"** — replaces "Digital o láser". Per kind, its
   three steps with small drawings (same as its page), then one plain table:

   |                        | Para productos                     | En hoja carta         |
   | ---------------------- | ---------------------------------- | --------------------- |
   | ¿Aguanta agua y refri? | Sí, también congelador             | No, para interiores   |
   | Forma                  | La que quieras                     | Tamaños fijos         |
   | Material               | Papel brillante o plástico (BOPP)  | Papel                 |
   | Precio                 | Desde N hojas grandes (settings)   | La más económica      |

3. **Cómo funciona** — unchanged.
4. **"Para imprimir tú mismo"** — the Tienda strip stays; its intro says
   "con tu impresora de casa u oficina, o con una impresora de etiquetas".
5. **Preguntas frecuentes** — six native `<details>` items (no new
   dependency), answers:
   1. _¿Cuál etiqueta necesito?_ — one line per kind with links.
   2. _¿Sirven para el refrigerador o el congelador?_ — "Sí, las etiquetas
      para productos en BOPP con laminado aguantan refrigerador y
      congelador. Las de hoja carta son para interiores."
   3. _¿Puedo imprimirlas yo?_ — sheets for a laser printer (toner; not
      inkjet) or a label printer with rolls, linking to the Tienda paths.
   4. _¿Qué archivo subo?_ — PDF, PNG, JPG, SVG o AI, from Canva,
      Illustrator or CorelDRAW.
   5. _¿Cuánto tardan?_ — "Listas en 3 días hábiles. Con envío, unos 2 días
      hábiles más (alrededor de 5 en total)."
   6. _¿Hacen envíos?_ — pickup in Monterrey, or shipping anywhere in Mexico
      for the flat price from Ajustes → Envío.
6. **Trust line** — unchanged.

## Label pages

Before the form, on both pages (from `label-kinds.ts`):

- title (the new name) and the promise;
- the uses as chips;
- the three steps as small illustrated cards;
- a dashed link to the other kind: productos → "¿Son para códigos de
  barras, regalos u oficina? Mira las etiquetas en hoja carta →"; en hoja →
  "¿Va en un producto que vendes, o al refri? Mira las etiquetas para
  productos →";
- en hoja only: "¿Prefieres imprimirlas tú? Compra hojas en blanco →"
  (`/hojas-laser`).

When the page opens with `?editar=` or `?pedido=`, the uses and steps
collapse to the title and one "how" line: the customer already knows the
product. The rest of the designers is unchanged.

## Tienda

- Title "Imprime tus etiquetas tú mismo", subtitle linking back: "¿Prefieres
  que nosotros las imprimamos? Crea tu etiqueta →".
- Two path cards above the products (they also act as the filters):
  - **Con tu impresora de casa u oficina** (`?categoria=laser`): "Hojas
    tamaño carta de etiquetas, ya precortadas." Hint: "Solo para impresora
    láser (tóner). No sirven en impresoras de tinta." Products: hojas,
    DinLabel.
  - **Con una impresora de etiquetas** (`?categoria=termica`): "Una
    impresora pequeña que imprime rollos de etiquetas, una tras otra. Ideal
    para envíos e inventario." Hint: "Usa rollos 4×6, 4×4, 4×2 o 4×1 in y una
    cinta (ribbon). No usa tinta ni tóner." Products: impresoras, rollos,
    ribbons, DinLabel.
- The "Todo" filter and the grid stay. `?categoria=` ids stay `laser` and
  `termica`.
- The blank sheets product page shows the same "Solo para impresora láser
  (tóner)" warning. Product names: "Hojas de etiquetas para impresora
  láser", "Rollos para impresora de etiquetas", "Ribbons para impresora de
  etiquetas", "Impresoras de etiquetas".

## Drawings

Reuse `CutSheet`, `HeroArt` and `SheetDiagram`. Add a few small inline SVG
step drawings in the same line style (`src/components/site/`): upload,
big sheet, cutter, letter sheet in a printer. No photos, no new
dependencies. Icons from `lucide-react` (already installed).

## Testing

- Unit: `label-kinds.test.ts` — both kinds have a name, href, 3 steps and
  uses; hrefs match `KIND_EDIT_PATH`; the menu (`CREATE_LABEL_OPTIONS`)
  matches. `groups.test.ts` keeps checking every product is in a path.
- Redirects: e2e — `/etiquetas-digitales?editar=x` lands on
  `/etiquetas-para-productos?editar=x`, same for laser and `?pedido=`;
  `/configurador` lands on the productos page.
- Existing unit and e2e tests that look for the old names or paths are
  updated.
- New e2e: each home card leads to its page; the FAQ opens and answers;
  the Tienda shows both paths and the "solo láser" hint; the cross link on
  each label page goes to the other.

## Out of scope

Settings keys and admin internals, prices and pricing logic, photos, a
quiz, translating anything to English, changing the designers' forms.

## Changes after review

- The blank sheets work in **laser and inkjet** printers (the owner
  corrected this). The Tienda hint is "Funcionan en impresoras láser y de
  tinta.", the sheet product is "Hojas de etiquetas para tu impresora" with
  the highlight "Para impresoras láser y de tinta", and the "solo láser"
  warning is gone everywhere (no product `warning` field).
- Fridge and freezer are promised only for BOPP with laminado: tag "En BOPP
  con laminado: aguanta refri y congelador", promise and home table say so.
- Staff labels are built from `label-kinds.ts` (`staffLabel`: "Para
  productos (digital)", "En hoja carta (láser)"); the admin order page adds
  "(digital)" / "(láser)" after custom line titles.
- The label pages show only the title, promise, uses and the links (to the
  other kind; en hoja also "Compra hojas en blanco"): the three steps stay
  on the home page, and the "Impresas en Monterrey" line is gone from them.
- The FAQ formats the shipping price as currency ("$150.00").

