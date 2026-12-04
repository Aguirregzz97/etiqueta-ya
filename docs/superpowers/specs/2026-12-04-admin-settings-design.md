# Admin settings (`/admin/ajustes`) — design

## Goal

The owner sets profit and layout numbers from the admin panel instead of
asking for a code change:

- **Etiqueta digital:** utilidad, comisión, planilla margins and the gap
  between nested labels.
- **Etiqueta láser:** utilidad, comisión, and each format's sheet layout
  (margins and gaps). These are the provisional `TODO(owner)` values today.
- **Tienda:** utilidad and comisión for catalog products (blank laser sheet
  packs now, rolls, ribbons and printers once priced).

Every save is kept as a version, with who saved it and when, and an older
version can be restored.

## Out of scope

IVA, the FX buffer, the fallback exchange rate, minimums (40 planillas,
laser printed minimum, 250-sheet packs), material and cut costs, supplier
list prices, label sizes and corner radii stay in code. Editing who gets
the new-order email is a separate change (see `docs/PENDING.md`).

## Settings shape

Percentages are stored as fractions (0.34), lengths in inches except the
planilla gap, which the workbook gives in millimetres.

```ts
interface Settings {
  digital: {
    utilidad: number; // 0.34
    comision: number; // 0.08
    sheetMarginXIn: number; // 0.551185  = (11 − 9.89763) / 2
    sheetMarginYIn: number; // 0.553150  = (17 − 15.8937) / 2
    labelGapMm: number; // 2
  };
  laser: {
    utilidad: number; // 0
    comision: number; // 0.08
    formats: Record<
      LaserFormatId,
      { marginTopIn: number; marginLeftIn: number; gapXIn: number; gapYIn: number }
    >; // today's values from src/lib/laser/formats.ts
  };
  tienda: {
    utilidad: number; // 0
    comision: number; // 0.08
  };
}
```

`DEFAULT_SETTINGS` holds exactly today's values, so prices and layouts do not
change until the owner saves something different. The digital printable
area is derived: `11 − 2 × sheetMarginXIn` by `17 − 2 × sheetMarginYIn`,
which reproduces the workbook's 9.89763 × 15.8937.

### Validation (zod, shared by the form and the server action)

- Each percentage is 0–90 %, and `utilidad + comision < 100 %` per section
  (the price formula divides by `1 − utilidad − comision`).
- Lengths are ≥ 0. Digital sheet margins are < half the sheet side; the gap
  is ≤ 25 mm.
- Laser: with the format's fixed label size and count, the labels must fit
  on the letter sheet:
  `marginLeftIn + cols × width + (cols − 1) × gapXIn ≤ 8.5` and the same
  for rows against 11.
- Error messages are Spanish and attached to the field.

Stored data is parsed with the same schema merged over `DEFAULT_SETTINGS`,
so a field added later gets its default and a bad row never breaks pricing
(it falls back to defaults and logs an error).

## Storage

New table `settings_version`, append-only:

| column | type |
| --- | --- |
| `id` | serial primary key |
| `data` | jsonb, the full `Settings` |
| `created_at` | timestamptz, default now |
| `created_by` | text, FK `user.id`, on delete set null |
| `restored_from` | integer, nullable, the version a restore copied |

The current settings are the newest row; with no rows, `DEFAULT_SETTINGS`.
Restore inserts a new row copying the old one's data, so history is never
rewritten.

Saving sends the version id the form was loaded from. If a newer version
exists, the save is rejected with "Alguien guardó cambios mientras
editabas. Recarga para ver la versión actual." so two admins can't silently
overwrite each other.

## Reading settings

`getSettings()` (server only) reads the newest row, wrapped in React
`cache()` so a request reads it once. No cross-request cache: it is one
small indexed query, and a save is visible on the next request without
invalidation.

## Pricing and layout take settings as input

The pure functions stop importing the constants and take the values as
arguments:

- **Digital:** `quoteOrder(config, mxnPerUsd, settings.digital)`; the
  sheet layout takes the printable area and gap from `settings.digital`.
  `MARGIN` and `AGENT_COMMISSION` go away (their values live in
  `DEFAULT_SETTINGS`). The cost breakdown labels show the current
  percentages.
- **Laser:** `quoteLaserLabels(input, mxnPerUsd, settings.laser)` with
  price = list ÷ (1 − utilidad − comisión) × FX × (1 + buffer) × (1 + IVA).
  With utilidad 0 this equals today's price.
- **Tienda:** `variantPriceMxn(variant, mxnPerUsd, settings.tienda)`, same
  formula.
- **Laser layout:** `laserFormats(settings.laser)` returns the five formats
  with their margins and gaps applied. Everything that draws or measures a
  sheet (`labelRects`, sheet previews, the PDF/PNG templates) receives these
  resolved formats instead of reading `LASER_FORMATS` directly. Ids, names,
  sizes and counts stay static, so cart parsing and URLs are unaffected.
- **Cart and checkout:** `PriceContext` gains `settings`. Checkout re-prices
  every line on the server with the current settings, as it already does
  with the current exchange rate. Paid orders keep the prices stored on
  them.

Pages that price or draw (home, both designers, Tienda and product pages,
cart, checkout, template route) call `getSettings()` and pass the relevant
section down, as they already pass `mxnPerUsd`.

## Admin page

Route `/admin/ajustes`, linked from the user menu ("Ajustes (admin)", under
"Pedidos (admin)") for staff, and from the top of `/admin/pedidos`.
Staff can view; only `owner` sees the inputs enabled and can save (checked
again in the server action).

Tabs:

1. **Etiqueta digital**
   - *Precio:* utilidad and comisión inputs (in %). A live example under them:
     "1,000 etiquetas de 3 × 2″, BOPP blanco, laminado mate: $X → $Y"
     (current vs. edited), using today's exchange rate.
   - *Planilla:* margin left/right and top/bottom (in), gap between labels
     (mm). An 11 × 17 preview with the printable area and the example
     label nested, plus "N etiquetas por planilla".
2. **Etiqueta láser**
   - *Precio:* utilidad and comisión with a live example (1,000 labels,
     50 por hoja, color).
   - *Formatos:* one card per format (name, size, count) with top margin,
     left margin, gap between columns, gap between rows, and a mini letter
     sheet preview. Labels that would leave the sheet turn red with the
     validation message.
3. **Tienda** — utilidad and comisión with an example (a 250-sheet pack).
4. **Historial** — newest first: date, who saved, and the fields that
   changed ("Láser · utilidad 0 % → 10 %"). Each older version has
   "Restaurar", which asks for confirmation and then saves a new version.

A sticky bar at the bottom appears when the form differs from the saved
version: "Cambios sin guardar" with "Descartar" and "Guardar cambios".
After saving, an inline status message (like the order panel's) confirms and the page shows the new version. Leaving
with unsaved changes asks for confirmation.

## Testing

- Unit: the settings schema (limits, the sum rule, the laser fit rule,
  merge over defaults); every pricing function with default settings
  equals today's results; with custom settings the price changes as the
  formula says; `laserFormats` applies the layout; the digital layout with
  a different margin/gap changes labels per planilla; the history diff.
- DB (`*.db.test.ts`): save, newest wins, restore copies, stale-version
  save is rejected, staff can't save.
- E2E: the owner changes laser utilidad, saves, and the laser designer's
  price changes; restoring the previous version brings it back.

## Docs

CLAUDE.md: the settings table, `getSettings()`, and that pricing and laser
layout values come from settings with defaults in code. Remove the laser
margins item from `docs/PENDING.md` once the owner has entered real values
(the `TODO(owner)` comment moves to the defaults).
