# Designer simplification: digital size reset, friendlier laser designer

Date: 2026-12-07
Status: approved design, not yet implemented

## Feedback

1. **Digital labels** (`/etiquetas-digitales`): after changing width or height
   there is no way back to the design's own size short of re-uploading or
   remembering it.
2. **Laser labels** (`/etiquetas-laser`): customers don't understand ratios
   ("2.63 : 1"), the format cards show both a sheet and a single label (and
   only a grey grid for 30/50/80), and the step under them is a wall of text
   (ideal size, ratio, PDF/PNG templates, a blank-sheets link, a warning
   sentence, the fit choice). Customers don't know labels come many to a
   sheet.

## 1. Digital: "Usar el tamaño de mi diseño"

- When a design is loaded (`assetLoaded`), the configurator remembers the
  size it fitted to the artwork: `designSizeIn: { widthIn, heightIn } | null`
  in the configurator state. A new upload replaces it; `restore` (editing a
  cart line, reordering) sets it from the asset the same way `assetLoaded`
  computes it (`fitAspectIn` of `physicalSizeIn`, or of the pixel proportion
  at the restored width), without changing the restored size.
- The sizing is one pure function, `designSizeFor(asset, widthIn)` in
  `src/lib/configurator/state.ts`, used by `assetLoaded`, `restore` and tests.
- `SizePicker` shows, under the size fields, a button
  **"Usar el tamaño de mi diseño (3 × 2 in)"** (size in the current unit,
  `formatLength`) only when a design size is known and the current size
  differs from it (compared at 0.001 in). Clicking dispatches
  `{ type: "resetToDesignSize" }`, which applies `designSizeIn` with
  `withSize` (same clamping as uploads). Circles: shown when the diameter
  differs from the design's width; resetting a circle uses the design width.

## 2. Laser designer

### No ratios

Remove every ratio from the UI: the "Tu diseño 1.35 : 1 · Formato horizontal…"
box (`DesignRatio`), the cards' "Diseño ideal 2.63 : 1", and the sentence "Lo
ideal es un diseño de … (proporción …)". The pure helpers that only fed them
(`formatRatio`, `designRatioText`, `designShape`, `DESIGN_SHAPE_TEXT`,
`fitSentence`) are deleted with their tests.

### Step 2: "¿Cuántas por hoja?"

- Step title "Elige tu etiqueta" → **"¿Cuántas por hoja?"**; its summary stays
  "1½ × 1 in · 50 por hoja".
- Each format card shows **only the sheet** (no separate single label), with
  the customer's design drawn in **every** label (all formats, including 30,
  50, 80), fitted by the chosen mode. Then: "**50** por hoja", "1½ × 1 in ·
  Chica".
- **Badge**, one per card, plain words (`fitBadge`):
  - design matches the label's shape (within the existing 3% tolerance):
    **"✓ Cabe perfecto"** (green);
  - else, the closest format: **"La más parecida"** (green outline);
  - else: "Quedan bordes" (contain) / "Se recorta" (cover) (amber).
  No badge before a design is uploaded or when its shape can't be measured.
- Drawing many copies cheaply: the sheet becomes one SVG
  (`SheetArt`): the design is a single `<symbol>` with an `<image>`
  (`preserveAspectRatio` `xMidYMid meet` for contain, `slice` for cover,
  clipped to the label), placed with `<use>` at every label position from
  `labelRects(format)`. The image is decoded once whatever the count. Labels
  keep their outline and rounded corners (`cornerRadiusIn`). Files without a
  preview (some AI/CDR) show the empty sheet with label outlines, as today.

### Fit choice, only when needed

- When the design's shape matches the selected format: nothing below the
  cards.
- When it doesn't: one box — **"Tu diseño no tiene la misma forma que la
  etiqueta de 2⅝ × 1 in."** — "Elige cómo acomodarlo:" and two options, each
  with a tiny picture of a label with the design placed that way:
  **"Que se vea completo"** ("Queda espacio en blanco arriba y abajo" / "a los
  lados", by direction) and **"Que llene la etiqueta"** ("Se recorta un poco a
  los lados" / "arriba y abajo"). `FIT_MODES_TEXT` becomes these two titles.
- Shape unknown (can't measure the file): one line "No podemos medir tu
  archivo; revisa que mida 2⅝ × 1 in." (as today).

### Templates and blank sheets

- Step 1, under the upload box, only while no design is uploaded: "¿Aún no
  tienes diseño? **Descarga una plantilla** con el tamaño exacto de la
  etiqueta." It links to the PDF template of the selected format
  (`/api/laser/plantilla/<id>`); the PNG link is removed from the designer
  (the route keeps `?tipo=png`).
- The "¿Prefieres imprimirlas tú? Compra las hojas en blanco…" link is
  removed from the designer.

### Main preview

- The "Etiqueta / Hoja" toggle is removed; the preview always shows the
  sheet (`FittedSheet`, the same SVG), caption "Hoja carta · 50 etiquetas".

## Testing

- Unit: `designSizeFor` (PDF physical size, pixel proportion, clamping);
  reducer `resetToDesignSize` and `restore` setting `designSizeIn`;
  `fitBadge` (perfect / closest / bordes / recorte); fit option texts by
  direction.
- E2E (`e2e/configurator.spec.ts`): upload, change the width, the button
  appears with the design size, click restores it and the button goes away.
- E2E (`e2e/laser.spec.ts`): update to the new texts — "✓ Cabe perfecto" on
  the matching card, no ratio text on the page (`/\d+(\.\d+)? : \d/` absent),
  no fit box for a matching design, the fit box and its two options for a
  non-matching one, the template link before upload and not after, no
  "Etiqueta/Hoja" toggle; each card's sheet draws the design (`<use>` count
  = labels per sheet).

## Out of scope

- Changing formats, prices, or the quantity and print steps.
- Removing the template or blank-sheet routes/pages themselves.
