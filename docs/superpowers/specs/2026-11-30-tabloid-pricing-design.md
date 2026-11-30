# Tabloid sheets, real pricing and sheet previews: design

**Date:** 2026-11-30
**Revises:** `2026-11-30-label-configurator-design.md`. This spec governs wherever the two conflict.
**Source of truth for pricing:** the owner's workbook `Cotizador Planillas CT - 30112026 Version 1.8.xlsm`. It covers the "Cotizador Planillas", "Costos Material" and "Costos Corte" sheets, and the `EvaluarOpcionAcomodo2` VBA macro.

## Why

EtiquetaYa prints custom labels on **11" × 17" tabloid sheets** ("planillas"), then cuts them. The labels per sheet, the cut length and the number of sheets set the price, not label area. The first POC priced labels per square inch, offered five materials, and allowed a "cut from my file" shape. None of that matches how the shop actually works.

## Scope

**Removed**
- Materials couché satín mate, BOPP transparente and BOPP metalizado.
- The `file-contour` shape ("Corte según mi archivo") and its preview overlay.
- Placeholder per-in² pricing, volume discounts and the setup fee.
- The 3D "Rollo" scene.
- Backdrop swatches. They existed only for transparent BOPP. The bottle stays amber.
- Fixed quantity steps.

**Added**
- Real per-sheet pricing.
- A port of the sheet-layout macro.
- A USD→MXN exchange rate from Banxico.
- A 2D "Planilla" preview.
- A 3D "Planilla" scene.

## Options

| Group | Choices (es-MX label, then help text) |
|---|---|
| Material | **Satín brillante** (`satin-gloss`): "Papel con brillo, de apariencia y tacto de papel. Ideal para productos secos y empaques."<br>**BOPP blanco** (`bopp-white`): "Película plástica blanca, más resistente: aguanta agua, aceite y rasgaduras." |
| Laminado | **Sin laminar** (`none`), **Laminado brillante** (`gloss`), **Laminado mate** (`matte`) |
| Forma | Rectángulo, Redondeada (r = 0.125"), Círculo, Óvalo |
| Tamaño | Width × height in inches (cm display stays). The label must fit the printable area in some orientation. The short side can be at most 9.89763", the long side at most 15.8937", and the minimum is 0.5". |
| Cantidad | The customer types how many labels they need. The order rounds up to whole sheets, with a minimum of **40 sheets**. |

Defaults: Satín brillante, sin laminar, Redondeada, 3 × 2 in, 1,000 labels.

## Sheet layout (port of `EvaluarOpcionAcomodo2`)

- The printable area is **9.89763" × 15.8937"**, centered on an 11" × 17" sheet.
- The gap between labels is **2 mm** (2 / 25.4 in). The owner chose to match the workbook rather than use 1/8".
- Layout uses each label's **bounding box** (w × h).

For each of four options, the macro does the following:

1. Pick the orientation:
   - Option 1: normal.
   - Option 2: rotate the label.
   - Option 3: rotate the sheet.
   - Option 4: rotate both.
2. Reject the option and score 0 if any of these hold:
   - `w + h > W + H`
   - `w > H` or `h > H`
   - `w > W` and `h > W`

   Here W×H is the oriented printable area. This uses the macro's checks verbatim.
3. Fit the main grid:
   - `cols` = how many `w` fit across `W` with the gap between them.
   - `rows` = how many `h` fit down `H` with the gap between them.
   - `usedW` = the width the grid occupies.
4. Fit the extra block. In the strip to the right of the grid, starting at `usedW + gap`, place labels **rotated 90°**:
   - `cols2` = how many rotated widths (`h`) fit before `W`.
   - `rows2` = how many rotated heights (`w`) fit down `H`.
5. Score the option as `cols·rows + cols2·rows2`.

The best score wins. Ties go to the lowest option number, as in the macro's strict `>`.

Output: `{ perSheet, option, cols, rows, cols2, rows2, usage }`. Usage is `perSheet·w·h / (W·H)`. The output also includes placements: each label's x, y and rotation in sheet inches, used by both previews.

Reference results, computed with this algorithm at a 2 mm gap:

| Label | Per sheet |
|---|---|
| 4.25 × 3.687 | **8** (2×4). Matches the workbook's example. |
| 3 × 2 | 21 |
| 2 × 2 | 28 |
| 1 × 1 | 126 |
| 4 × 6 | 4 |
| 5.15 × 1.85 | 15 (option 2) |

## Pricing (USD per sheet, then MXN)

All constants live in one file, `src/lib/configurator/pricing-config.ts`, with comments that name the workbook cell each value comes from.

**Material + laminate, USD per tabloid** ("Costos Material"):

| | none | gloss | matte |
|---|---|---|---|
| satin-gloss (Papel Brillante) | 0.653689041048226 | 0.77225705408191025 | 0.79349056000191021 |
| bopp-white (BOPP FLX066314) | 1.0400873099415207 | 1.1586553229752048 | 1.179888828895205 |

**Cut cost per sheet** ("Costos Corte"), where n = labels per sheet:

- `minutes = (74.64 + 0.4765·n) / 60`
- `labor = minutes × 4.6052631578947372 / 60`. The rate is USD/hour, linked from the external "Costos 1" workbook. The cached value is used here.
- `cutMeters = perimeterIn × n × 0.0254`
- `blade = (10 / 15000) × cutMeters`
- `cut = (labor + blade) × (1 + 0.10)`

**Perimeter by shape** (a deliberate improvement over the workbook's rectangle-only `2w+2h`):

| Shape | Perimeter |
|---|---|
| Rectangle | `2(w + h)` |
| Rounded | `2(w + h) − 8r + 2πr`, with r = 0.125 |
| Circle | `π·w` (w = h) |
| Oval | Ramanujan: `π[3(a+b) − √((3a+b)(a+3b))]`, with a = w/2, b = h/2 |

**Sheet sale price, USD:** `(material + cut) / (1 − 0.34 − 0.08)`. The 0.34 is CT margin and the 0.08 is agent commission. The workbook's ROUNDUP to 4 decimals is **not** applied mid-chain. Rounding happens only in MXN, as below.

**Order:**
1. `sheets = max(40, ceil(labels / perSheet))`
2. `labelsDelivered = sheets × perSheet`
3. `rate = fixMxnPerUsd × (1 + 0.02)`. The FX buffer is configurable.
4. `subtotal = round2(sheetPriceUsd × sheets × rate)`
5. `iva = round2(subtotal × 0.16)`
6. `total = round2(subtotal + iva)`
7. `unitPrice = round2(total / labelsDelivered)`

The breakdown lines must still add up exactly to the total, per the earlier ruling.

If a label fits on no sheet, `perSheet = 0`. The size limits should prevent this. If it still happens, the price shows "Tamaño fuera de la planilla" and checkout is disabled.

## Exchange rate

- `src/lib/fx/banxico.ts` (server only) fetches `GET https://www.banxico.org.mx/SieAPIRest/service/v1/series/SF43718/datos/oportuno` with header `Bmx-Token: process.env.BANXICO_TOKEN`.
  - It parses `bmx.series[0].datos[0].dato`, a string such as "19.7268".
  - It caches with `fetch(..., { next: { revalidate: 43200 } })`, which is 12 hours.
- `/configurador/page.tsx` (a server component) awaits the rate and passes `{ mxnPerUsd, source: "banxico" | "fallback", date }` to `<Configurator>`.
- Any failure falls back to `FALLBACK_MXN_PER_USD = 19.75` and `source: "fallback"`. Failures include a missing token, a non-200 response, a parse error, a non-positive value, or a 5 s timeout. The page never fails because of the rate.
- The price summary shows a small note: "Tipo de cambio: $19.73 MXN/USD (Banxico FIX, 30/11/2026)". On the fallback path it says "Tipo de cambio de referencia".
- The token stays server-side. It never reaches the client bundle, and nothing logs it.

## Quantity UI

- A number input labelled "¿Cuántas etiquetas necesitas?", with es-MX grouping on blur.
- Beneath it is a live line: "Recibes **1,008** etiquetas en **48** planillas (21 por planilla)".
- If the customer asks for fewer than the 40-sheet minimum, the input value is kept and the line adds "Pedido mínimo: 40 planillas (840 etiquetas)". The price uses 40 sheets.
- Optional quick-pick chips: 500, 1,000, 2,500, 5,000.

## Previews

**2D**
- A segmented toggle at the top of the preview panel switches between "Etiqueta" (the current stage, unchanged apart from the removed options) and "Planilla".
- **Planilla** is an SVG in inch units with:
  - the 11×17 sheet in white;
  - the printable area as a dashed rectangle;
  - every placement drawn as the label's shape, filled with the design (`<image>`, rotated for rotated placements) or the sample gradient;
  - thin cut lines.
- The sheet is portrait or landscape following the winning option.
- A badge reads "21 por planilla · 80% aprovechado".

**3D**
- "Ver como" becomes **Botella** | **Planilla**.
- Planilla is a flat 11×17 sheet, tilted toward the camera. The labels are placed from the same placements, using the existing label texture and surface.
- The bottle is unchanged. Its colour is fixed to amber.
- Material looks are as follows:
  - Satín brillante uses the old gloss paper look.
  - BOPP blanco uses the white film look.
  - Laminado brillante adds a clearcoat with a smooth surface.
  - Laminado mate adds a clearcoat with high clearcoatRoughness and raised roughness. It must look visibly less shiny than brillante.

## Data model changes

```ts
type MaterialId = "satin-gloss" | "bopp-white";
type LaminateId = "none" | "gloss" | "matte";      // replaces FinishId
type ShapeId = "rectangle" | "rounded" | "circle" | "oval";
interface LabelConfig {
  material: MaterialId; laminate: LaminateId; shape: ShapeId;
  widthIn: number; heightIn: number; unit: Unit;
  labels: number;                                   // requested labels; replaces quantity
}
```

The reducer actions follow these renames. Backdrop is removed. The `previewMode: "label" | "sheet"` toggle is component state, not part of `LabelConfig`.

## Testing

- **Unit (Vitest)**
  - `sheet-layout.test.ts`: the reference table above, a label too large, a label that fits only rotated, placements count = perSheet, and all placements inside the printable area without overlap.
  - `pricing.test.ts`: the material table lookup, cut cost for the workbook example (n = 8, perimeter 15.874 → 0.11276024759485381), and the workbook sheet price check. 4.25×3.687 Papel Brillante with Laminado Brillante gives a sale price of 0.88501730167676407 / 0.58 = 1.5259 USD/sheet, matching cell B22 within 1e-4. Also: the 40-sheet minimum, MXN conversion with buffer, and the breakdown-sums-to-total grid.
  - `perimeter.test.ts`: the four formulas, with circle = oval when w = h.
  - `banxico.test.ts`: parse OK, missing token gives the fallback, bad JSON gives the fallback, and non-positive gives the fallback. `fetch` is stubbed.
- **E2E (Playwright)**
  - Update the existing flow for the new options.
  - Add: the Planilla toggle shows N label placements matching the badge, and the quantity line rounds up to sheets.
  - E2E runs without a token, so it uses the fallback rate. Assert the structure, not a specific peso amount.

## Out of scope

- The Carta (8.5×11) sheet and the Carta vs. Tabloide comparison.
- Polyester and UV laminates.
- The 10-sheets-per-design-change rule (multi-design orders).
- Stripe.
