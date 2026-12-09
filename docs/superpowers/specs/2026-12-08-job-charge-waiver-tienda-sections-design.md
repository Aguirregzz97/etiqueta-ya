# Job charge waiver from $1,500, and per-product Tienda settings

## 1 · "Sin cargo por trabajo" from a threshold

### Settings (`src/lib/settings/schema.ts`)

- `DigitalSettings.waiveFixedFromMxn` and `LaserSettings.waiveFixedFromMxn`:
  MXN before IVA, default **1500**, validated like the job charge
  (0–100,000, whole centavos). **0 turns the waiver off** (the charge always
  applies, as before). Laser has one threshold for both B/N and color.
- Stored versions without the field get the default (the existing merge
  over defaults).
- Ajustes: "Sin cargo por trabajo desde" (MXN, antes de IVA) next to
  "Cargo por trabajo" in the digital tab, and once in the laser tab (below
  the B/N and color charges). Help text: "Si las etiquetas de un producto
  suman esto o más (antes de IVA), no se cobra el cargo por trabajo. 0 =
  siempre se cobra."
- Price history (`diff.ts`): "Digital · sin cargo desde", "Láser · sin cargo
  desde".

### Rule (per custom label line)

`products = round2(sheet price × sheets × rate)` (today's amount before the
charge). The charge applied is `0` when `waiveFixedFromMxn > 0` and
`products >= waiveFixedFromMxn`, else the configured `fixedMxn`. IVA and the
total follow from the new subtotal as today. Both `quoteOrder`
(`src/lib/configurator/pricing.ts`) and the laser quote
(`src/lib/laser/pricing.ts`) apply it and report it:

```ts
fixedMxn: number;          // the charge applied (0 when waived)
waiveFromMxn: number | null; // the threshold, null when off
fixedWaived: boolean;      // true when the threshold removed a charge
```

Everything that prices from these quotes follows: designers, quantity
presets and price per label, cart, checkout and Stripe amounts.

### What customers see

Both designers, under the price (where `PriceLines` renders):

- below the threshold, with a non-zero charge: "Sin cargo por trabajo desde
  $1,500" (threshold formatted as MXN);
- waived: the "Cargo por trabajo" row is absent (it's $0) and a line "Sin
  cargo por trabajo" shows;
- threshold off or charge 0: nothing extra.

## 2 · Tienda settings per product

### Settings

`TiendaSettings` becomes per product:

```ts
interface TiendaSettings {
  /** Hojas de etiquetas para tu impresora (/hojas-laser). */
  hojasLaser: ProfitRates & { sheetUsd: number; packSheets: number };
}
```

Defaults are today's: utilidad 0, comisión 0.08, sheetUsd 0.39,
packSheets 100. Validation as today (rates 0–90 % and summing below 100 %,
sheet cost, pack 1–10,000).

### Old versions

`readStoredSettings` upgrades a stored `tienda` that has the old flat fields
(`utilidad`, `comision`, `laserSheetUsd`, `laserPackSheets`) and no
`hojasLaser` into `hojasLaser` before merging, so saved values (and
restores of old versions) keep their prices. Unit-tested.

### Uses

- `variantPriceMxn` / `variantPriceParts` (`src/lib/catalog/products.ts`):
  blank laser sheets price from `tienda.hojasLaser` (sheet cost × pack,
  its utilidad and comisión). A variant with `priceUsd` and no Tienda
  section of its own has no price ("Precio por confirmar"); none exists
  today, and a product that gets priced gets its own section.
- `sellingUnitOf`, the cart's pack check (`src/lib/cart/kinds/catalog.ts`),
  `src/lib/catalog/actions.ts`, the Tienda cost breakdown and the Tienda
  tab read `tienda.hojasLaser`.
- Ajustes → Tienda: one section "Hojas de etiquetas para tu impresora" with
  Utilidad, Comisión, Costo por hoja (USD) and Hojas por paquete (the
  existing pack-size note stays).
- Price history labels: "Tienda · hojas · utilidad", "… comisión", "…
  costo por hoja", "… hojas por paquete".

## Testing

- Pricing: digital and laser quotes keep the charge below the threshold,
  drop it at and above it (`fixedWaived`), keep it when the threshold is 0;
  totals add up (`PriceParts`).
- Settings: defaults, validation of the new fields, upgrade of an old
  flat `tienda`, diff labels.
- Catalog: sheet price and pack from `hojasLaser`.
- e2e: Ajustes shows the new fields and saves them; a laser design shows
  "Sin cargo por trabajo desde $1,500" and, with enough sheets, "Sin cargo
  por trabajo"; the Tienda tab shows the sheets section.

## Out of scope

A cart-wide threshold, other Tienda products' prices, showing the
threshold in emails.
