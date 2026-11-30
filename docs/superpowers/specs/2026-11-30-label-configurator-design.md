# Label Configurator — Design

**Date:** 2026-11-30
**Status:** Approved in brainstorming, pending spec review
**Scope:** Proof of concept of the custom-label configurator for EtiquetaYa. Ends at a demo checkout; real payments (Stripe) are a later project.

## Goal

A customer uploads their label design, chooses material, finish, shape, size and quantity, and sees a live, realistic preview and price update instantly with every change. An optional 3D view shows the label on a product.

## Decisions

| Topic | Decision |
| --- | --- |
| Sales flow | Instant price + online payment is the target. POC stops at a demo checkout. Stripe comes later. |
| Pricing | Made-up placeholder formula, isolated in one file, replaced later with real rates. |
| File formats | PDF, PNG, JPG, SVG get a live preview and are promoted as recommended. AI previews via pdf.js when saved with PDF compatibility. CDR is accepted with a placeholder preview (no server conversion in POC). |
| Shapes | Rectangle, rounded rectangle, circle, oval, and "my file includes the cut line". No auto-generated contour cut in POC. |
| Size / quantity | Placeholder limits: 0.5"–12" per side, free input + presets, inch/cm toggle. Quantity in preset steps. |
| Rendering | Client-side only. Layered SVG preview. Uploaded files never leave the browser in the POC. |
| 3D | Optional "Ver en 3D" view, lazy-loaded. |
| Layout | Preview left + options panel right (layout "A"), with short help text under each option group. Mobile: preview on top, panel below, sticky price bar. |

## Catalog (POC values, all in `options.ts`)

**Materials**

| id | Label (es) | Preview treatment |
| --- | --- | --- |
| `coated-matte` | Couché satín mate | Slight paper grain, softened saturation |
| `coated-gloss` | Couché satín brillante | Boosted saturation, moving light streak |
| `bopp-white` | BOPP blanco | Clean bright white, smooth |
| `bopp-clear` | BOPP transparente | See-through label over a selectable backdrop |
| `bopp-metallic` | BOPP metalizado | Brushed-silver base with metallic sheen |

**Finishes:** `laminated` (Laminada) and `unlaminated` (Sin laminar). Default: `unlaminated`.

**Shapes:** `rectangle`, `rounded` (fixed 0.125" corner radius), `circle` (width = height enforced; switching to circle sets height to the current width), `oval`, `file-contour` (cut path comes from the customer's file; no dashed cut line drawn; note "Corte según tu archivo").

**Size:** 0.5"–12" per side. Presets: 1×1, 2×2, 3×2, 3×3, 4×2, 4×6 in. Unit toggle in / cm; values are stored internally in inches and converted for display only, so toggling never accumulates rounding error.

**Quantity steps:** 100, 250, 500, 1,000, 2,500, 5,000. Default 500.

**Transparent backdrops** (`bopp-clear` only): clear glass, amber bottle, dark plastic. Default amber.

Each material, finish and shape carries one line of Spanish help text (e.g. BOPP: "Plástico resistente al agua y aceite, ideal para productos refrigerados o de baño").

## Placeholder pricing (`pricing.ts`)

All amounts in MXN.

```
area           = width_in × height_in            (bounding box, any shape)
unit_base      = area × material_rate
unit_lam       = area × 0.04  if laminated, else 0
subtotal       = (unit_base + unit_lam) × quantity × (1 − discount)
total_pre_tax  = subtotal + setup_fee (150)
iva            = total_pre_tax × 0.16
total          = total_pre_tax + iva
```

Material rates (MXN / in²): mate 0.10, brillante 0.11, BOPP blanco 0.16, BOPP transparente 0.18, BOPP metalizado 0.22.

Quantity discounts: 100 → 0 %, 250 → 5 %, 500 → 10 %, 1,000 → 20 %, 2,500 → 30 %, 5,000 → 40 %.

`calculatePrice(config)` returns `{ unitPrice, subtotal, setupFee, iva, total }`, all rounded to 2 decimals only at the output. The price summary shows the total plus "($X.XX por etiqueta)" and a small "Precios de demostración" tag while placeholder pricing is in use.

Example: 3×2", couché mate, laminada, 500 pcs → (0.60 + 0.24) × 500 × 0.9 = 378.00 + 150 = 528.00, IVA 84.48, total **$612.48 MXN**.

## Architecture

```
src/app/configurador/page.tsx          route; homepage "Comenzar" links here
src/lib/configurator/
  types.ts                             LabelConfig, ids for material/finish/shape/unit
  options.ts                           the catalog above + limits + help text
  pricing.ts                           calculatePrice(config)
  units.ts                             in↔cm conversion, size clamping, circle rule
src/lib/design-file/
  load-design.ts                       loadDesign(file) → DesignAsset (picks loader by type)
  load-image.ts                        PNG / JPG / SVG
  load-pdf.ts                          PDF and AI via pdf.js (first page)
  types.ts                             DesignAsset
src/components/configurator/
  use-configurator.ts                  state hook: config + asset + actions
  configurator.tsx                     layout A (client component)
  preview-stage.tsx                    layered SVG preview
  options-panel.tsx                    stacks the pickers below
  file-drop.tsx  material-picker.tsx  finish-picker.tsx
  shape-picker.tsx  size-picker.tsx  quantity-picker.tsx
  price-summary.tsx                    sticky price + "Pagar" → demo confirmation dialog
  preview-3d.tsx                       lazy-loaded via next/dynamic, ssr: false
```

**`DesignAsset`** is one of:
- `{ kind: "image", src, widthPx, heightPx, physicalSizeIn? }`, where `physicalSizeIn` is set for PDF/AI (from the page size) and is absent for raster/SVG.
- `{ kind: "placeholder", fileName, reason: "cdr" | "ai-no-pdf" | "unreadable" }`

`src` is a rendered image URL (object URL / canvas data URL) used by both the SVG preview and the 3D texture, so both views always match.

**State flow:** `useConfigurator` (React `useReducer`) is the single source of truth. Pickers dispatch actions, and the preview and price are pure derivations of state. On upload: if the asset has `physicalSizeIn`, width/height are set to it (clamped to limits). Otherwise the current width is kept and height follows the image's aspect ratio.

**Pickers** are built from shadcn components installed per the repo's workflow (expected: toggle-group or radio-group, input, slider if needed, dialog, tooltip, badge). Each shows its help line beneath.

**File drop** promotes PDF · PNG · SVG with a "Vista previa al instante" badge. AI and CDR are listed as "aceptados, sin vista previa garantizada". Drag-and-drop and click to browse.

## Preview rendering (`preview-stage.tsx`)

One `<svg>` in real-world units (viewBox in inches with a margin for rulers), scaled to fit its container. Layers, back to front:

1. **Backdrop:** checkerboard, or for `bopp-clear` the chosen backdrop (glass / amber / dark), selectable via small swatches on the stage.
2. **Design:** `<image>` fitted to cover the label and centered, clipped by the shape's `<clipPath>`. When there is no file: a built-in sample design. Placeholder assets: neutral fill + file name + "Exporta a PDF para ver tu etiqueta" (CDR) or the reason-specific tip.
3. **Material:** SVG filters / overlays per material (grain via `feTurbulence` for matte, saturation via `feColorMatrix` for gloss, reduced opacity for transparent, brushed gradient + `feSpecularLighting`-style highlight for metallic).
4. **Lamination:** subtle sheen overlay + edge highlight stroke.
5. **Shine:** gradient band whose position follows the pointer over the stage (gloss, laminated, metallic only). On touch devices it slowly sweeps on its own. Respects `prefers-reduced-motion` (static highlight).
6. **Cut line + rulers:** dashed magenta path of the shape, offset outside the art. Width/height dimension rulers in the active unit. A stage toggle hides both. Hidden for `file-contour`.

Option changes only change attributes of the affected layer. CSS transitions (~150 ms) on size/shape changes.

## 3D view (`preview-3d.tsx`)

- Opened from a "Ver en 3D" pill on the stage, rendered in a dialog. The module and three.js (`three`, `@react-three/fiber`, `@react-three/drei`) are only downloaded on first click.
- Two scenes: **bottle** (label wrapped on a cylinder with slow auto-rotation, orbit controls) and **roll** (a few labels on a roll core).
- Material mapping: matte → high roughness; gloss / laminated → low roughness + clearcoat; metallic → high metalness + environment map; transparent → label transmission over the bottle.
- Texture comes from the same `DesignAsset.src`, clipped to the shape.
- If WebGL is unavailable, the button is hidden.

## Errors and edge cases

| Situation | Behavior (copy in Spanish) |
| --- | --- |
| Unsupported type | Reject; list accepted formats |
| File > 50 MB (`options.ts`) | Reject; show the limit |
| Corrupt / password-protected PDF | Placeholder, reason `unreadable`: "No pudimos leer tu archivo" |
| AI without PDF compatibility | Placeholder, reason `ai-no-pdf`: tip to re-save with PDF compatibility or export to PDF |
| Multi-page PDF | Use page 1; note "Usamos la primera página" |
| Raster below 150 DPI at chosen size | Non-blocking warning "Tu imagen puede verse pixelada a este tamaño" |
| Size outside 0.5"–12" | Clamp on blur and show a hint |
| Circle shape | Width and height locked equal |

## Demo checkout

"Pagar" opens a dialog with an order summary (thumbnail, options, quantity, price breakdown) and a clear notice: "Pedido de demostración — todavía no se realiza ningún cobro." Nothing is stored or sent.

## Testing

- **Vitest** (new dev dependency) unit tests: `calculatePrice` (including the worked example above), discount steps, `units.ts` conversion/clamping/circle rule, `loadDesign` loader selection and placeholder reasons.
- **Playwright** (new dev dependency) single end-to-end test: open `/configurador`, upload a fixture PDF, assert size auto-fills, change material/finish/shape/quantity and assert the price text updates, click "Pagar" and see the demo dialog.
- Visual effects verified manually in the browser.
- CI gets `pnpm test` added. Dependency versions are checked against peer ranges per the repo's version-constraints notes.

## Out of scope (later projects)

- Stripe payments, order storage, file upload to a server, emails, admin panel.
- Real pricing and real machine limits (replace placeholders in `options.ts` / `pricing.ts`).
- Server-side CDR conversion.
- Auto-generated contour cut lines.
- The printer / software / blank-label catalog (product line 2).
- Accounts and order history.
