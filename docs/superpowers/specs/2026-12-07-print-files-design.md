# Print and cut files for digital labels

Date: 2026-12-07
Status: approved design, not yet implemented

## Goal

Generate, for each digital-label line of an order, the two files the shop
prints and cuts with — today made by an Illustrator plugin ("AIDCut") — so
staff download them from the admin panel: the **planilla PDF** (artwork on an
11 × 17″ sheet with registration marks) and the **cut file** (HPGL `.plt` for
the Shark SD contour cutter).

## What the current files are (reverse-engineered from 5 examples)

- **Print file** (`.ai`, actually PDF 1.6): one 11 × 17″ page (792 × 1224 pt
  portrait, or 1224 × 792 landscape). Four registration marks: solid black
  circles, **5 mm diameter, centers 10 mm from each edge**. A magenta arrow
  (≈15 mm, head at the far end) next to one mark showing the feed direction:
  landscape — right of the top-left mark, pointing left; portrait — below the
  top-right mark, pointing up. Labels nested with a 2 mm gap, some rotated.
- **Cut file** (`.plt`): ASCII, no line breaks.
  - Header: `CR;NAME<name>;SIZE<n>Bytes;COR<n>;SC1;MN4;MK1;MR1;TB25;16472,10376,400,400;CT1;`
    followed by exactly **1025 spaces**. `SIZE` = total file length − 7.
    `COR` = number of `PU` + `PD` coordinates (including the final `PU`).
    `16472,10376` = distance between mark centers in units.
  - Body: `IN;PA;` then per label `PU x0,y0;PD x0,y0;PD …;PD x0,y0;PU x0,y0;`,
    ending `PU16472,0;!PG;END;`. Curves are polylines.
  - Units: **40 per mm**. Frame (landscape page, verified by overlay on all
    examples): `X = 16472 − (pageX_mm − 10)·40`, `Y = (pageY_mm − 10)·40`,
    page coordinates from the top-left corner. A portrait page is the same
    frame rotated 90° clockwise: `X = 16472 − (pageY_mm − 10)·40`,
    `Y = 10376 − (pageX_mm − 10)·40`.
- Bleed measured on the round labels: ≈1 mm.

## Design

### Where

Admin order detail (`/admin/pedidos/[id]`): each **digital-label** line gets an
"Archivos de impresión" box: "Planilla (PDF)" and "Corte (PLT)" downloads and
"Imprime N planillas" (N = sheets for the line's label count with the current
digital settings). Laser and catalog lines get nothing. Files are named
`EY-<number>-<position+1> <title>.pdf|.plt` (ASCII-safe).

Routes (staff only, 404 for everyone else, never cached):
`/api/admin/pedidos/[id]/lineas/[posicion]/planilla.pdf` and `…/corte.plt`.
They read the order line's frozen `config` (a paid order's digital-label line)
and, for the PDF, the design file from Blob.

### Layout

The same layout as the customer's preview: `layoutSheet(widthIn, heightIn,
digitalSheetSpec(settings.digital))`. Page orientation follows
`layout.orientation`; the printable area is centered on the page; each
placement is at `(ox + p.x, oy + p.y)`; a rotated placement is the label
turned 90° clockwise about its top-left (as in `sheet-preview.tsx`).

### Planilla PDF (pdf-lib)

- Page 11 × 17″ in the layout's orientation; marks and arrow as above (arrow
  color CMYK 0/100/0/0).
- Artwork per placement, fitted like the preview (cover, centered):
  - margin = 0: into the label box grown by the **bleed** on every side,
    clipped to the label shape grown by the bleed (rectangle and rounded:
    offset rectangle, radius + bleed; circle/oval: rx/ry + bleed);
  - margin > 0: into the art box (`artBox`), clipped to `artPath`; no bleed.
- Sources: PDF and AI-with-PDF → embedded page 1 (vector); PNG / JPG →
  embedded image at full resolution; CDR, AI without PDF, SVG, or a file that
  fails to embed → each placement gets a thin gray outline and the text
  "Colocar diseño manualmente" (marks still drawn).
- The design is embedded once and placed N times.
- **Bleed** is a new digital setting `bleedMm` (default 1, "Sangrado" in
  /admin/ajustes → Etiqueta digital), valid 0 to half the label gap.

### Cut PLT

Pure writer (`src/lib/print/plt.ts`): outlines in page inches → cutter units
(rounded integers) via the frame above; header and padding exactly as the
examples; ASCII name (accents stripped, `;` removed). Outlines: rectangle 4
corners; rounded corners and ellipses as polylines with segments ≤ 0.25 mm.
The cut is the label's exact shape (never bleed or margin).

### Limits

- The marks occupy 12.5 mm from each edge; the default printable margins
  (≈14 mm) clear them. If the settings' margins ever put the printable area
  under the marks, the box shows a warning.
- The layout uses today's settings; if margins or gap changed since the order,
  the files follow today's layout (the box says so only by the sheet count).

## Testing

- Unit: frame mapping (a point from example 3 maps to its known page
  position), marks/arrow positions; shape outlines (counts, closure, extents,
  bleed offset); PLT header (`COR`, `SIZE`, 1025 spaces, ending); bleed
  validation; a generated PDF (pdf-lib reparse: page size by orientation).
- Manual: generate both files for a test line and overlay the cut on the PDF
  (as done on the examples).
- E2E: staff download both files for a seeded order line (content types, PLT
  header); a customer gets 404.
