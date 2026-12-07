# Laser size guide and preview measurements

Date: 2026-12-07
Status: approved design, not yet implemented

## Goal

Help customers fix a design that doesn't fit a laser format without adding
text to the form, and show real measurements on the laser preview. Laser
designer only.

## 1. Size guide dialog

- Opened from two small links (no new text in the form otherwise):
  "¿Cómo ajusto mi diseño?" inside the "Tu diseño no tiene la misma forma…"
  box, and "Guía de tamaños" after the template line in step 2.
- Title: "¿Cómo hago que mi diseño encaje?". Vendored `dialog`, scrollable.
- **La forma de tu etiqueta** (selected format): a drawing of its shape and
  "Una etiqueta de 2⅝ × 1″ es 2.6 veces más ancha que alta. Tu diseño debe
  tener esa misma forma para llenarla sin recortes ni espacios en blanco."
  ("más alta que ancha" for tall labels, "cuadrada" for square.) The ratio
  appears only here, secondary: "Proporción 2.63 : 1".
- **Tu diseño** (only with a measurable upload): the design's shape next to
  the label's, and advice by direction (`fitDirection`): wider → "Tu diseño
  es más ancho que la etiqueta: hazlo más alto o recorta los lados."; taller →
  "…más alto que la etiqueta: hazlo más ancho o recorta arriba y abajo.";
  match → "✓ Tu diseño ya tiene la forma de esta etiqueta." Then "Medida
  exacta: 2⅝ × 1 in · 6.67 × 2.54 cm · 788 × 300 px".
- **Qué medida usar para cada formato**: one row per format — shape drawing,
  "N por hoja", in, cm, px at 300 dpi, links "PDF" and "PNG" to
  `/api/laser/plantilla/<id>` (`?tipo=png`). The row whose shape matches the
  design is marked "✓ Tu diseño". Tip: "En Canva: Crear un diseño → Tamaño
  personalizado → escribe la medida en pulgadas o px."
- Pure helpers in `src/lib/laser/size-guide.ts`: `shapeSentence(w, h)`,
  `exactSizes(w, h)` (`{ inches, cm, px }` strings), `fixAdvice(direction)`,
  `ratioLabel(w, h)`; unit-tested.

## 2. Measurements on the preview

- A "Medidas" toggle (on by default) next to the "Hoja / Una etiqueta" switch.
- **Hoja**: the sheet drawn with room around it; dimension lines outside the
  sheet — sheet width ("8½″") on top and height ("11″") on the right, muted —
  and, in the brand color, the first label outlined with its width above the
  sheet (spanning that label) and its height on the left. Formats with one
  label per sheet show only the sheet's lines.
- **Una etiqueta**: the label enlarged with its width on top and height on
  the right.
- Inches with fractions (`formatInches`-style via `prettyInches`).
- Implementation: `SheetArt` gains `measures?: boolean` (extends its viewBox
  by a margin and draws the sheet as a rect when on); a new `MeasuredLabel`
  SVG draws one label with the design and its two dimension lines; a shared
  `Dimension` SVG component draws a line with end ticks and a label.

## Testing

- Unit: size-guide helpers (sentences for wide/tall/square, cm/px values,
  advice texts).
- E2E (`e2e/laser.spec.ts`): the dialog opens from "Guía de tamaños", lists
  the five formats with their px sizes, marks "✓ Tu diseño" on the matching
  row for a 3:2 design, and from the fit box for a mismatched design shows
  the advice; the preview shows "8½″" and "11″" and the label size with
  "Medidas" on, and hides them with it off; "Una etiqueta" shows the label's
  measures.
