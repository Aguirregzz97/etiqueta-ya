# Shipping (envío a domicilio)

Date: 2026-12-07
Status: approved design, not yet implemented

## Problem

Every order is assumed to be picked up in Monterrey. The cart and the order
page say "Recoges tu pedido en Monterrey. Si necesitas envío, escríbenos",
checkout sends Stripe only the products, the order stages say "Listo para
recoger", and the `order.fulfillment` column exists but is always `pickup`.

The shop wants to ship anywhere in Mexico. How shipping is priced isn't
settled: it will probably depend on the destination postal code (CP). For now
it is a flat **$150 MXN, IVA included**, and the code must make the later
CP-based pricing a change to one function.

## Decisions

| Question | Decision |
| --- | --- |
| Coverage | Anywhere in Mexico; price will depend on the destination (CP) later. |
| Where the address is entered | The CP in our cart (to price shipping before paying); the full address on Stripe's Checkout page (Mexico only, Stripe's own autocomplete). No Google Maps. |
| The fee | Flat price, IVA included, editable in `/admin/ajustes` → Envío (default $150). |
| Stages for a shipment | Same stages, labels by delivery type: pickup "Listo para recoger", shipment "Enviado". Marking "Enviado" asks for carrier and tracking number (both optional). |

## Customer flow

### Cart (`/carrito`)

- New "Entrega" choice above the pay button (`DeliveryPicker`):
  - **Recoger en Monterrey** — "Gratis". Default.
  - **Envío a domicilio** — a "Código postal" field (5 digits, `^\d{5}$`).
    With a valid CP it shows "Envío: $150.00"; without one the pay button is
    disabled with "Escribe tu código postal para calcular el envío."
- The choice and CP are kept in localStorage under `etiquetaya:delivery:v1`
  (`{ method: "pickup" | "shipping", postalCode?: string }`), for guests and
  signed-in customers alike (they aren't cart lines).
- The price breakdown (`PriceLines`) gets an **"Envío"** row before IVA when
  shipping is chosen. Like the other rows it is before IVA: $150 shows as
  Envío $129.31 and its $20.69 joins the IVA row; the total rises by exactly
  $150.00.
- Copy "Recoges tu pedido en Monterrey. Si necesitas envío, escríbenos"
  becomes the picker itself; no separate notice.

### Stripe Checkout

- Shipping: `shipping_address_collection: { allowed_countries: ["MX"] }` and
  one `shipping_options` entry with `shipping_rate_data`:
  `{ type: "fixed_amount", display_name: "Envío a domicilio", fixed_amount: { amount: <centavos>, currency: "mxn" }, tax_behavior: "inclusive" }`.
  Stripe's page and receipt show the shipping line; `amount_total` includes it.
- Pickup: no address collection, no shipping option (as today).

### Order page (`/pedido/[id]`)

- A "Entrega" block: "Recoger en Monterrey", or "Envío a domicilio" with the
  address (name, street lines, CP, city, state).
- Once shipped: "Paquetería: <carrier> · Guía: <tracking>" (whichever were
  given).
- Status text for the `ready` stage depends on the delivery type: pickup
  "Tu pedido está listo. Te contactaremos para coordinar la entrega." (as
  today); shipment "Tu pedido va en camino." plus the carrier/tracking line.

### Copy elsewhere

- Home (`src/app/page.tsx`) and `PageIntro` ("Impresas en Monterrey. Recoges
  tu pedido aquí.") → "Impresas en Monterrey. Recoge aquí o te lo enviamos a
  todo México."

## Pricing and data

### Settings

- New section `envio: ShippingSettings` in `Settings`
  (`src/lib/settings/schema.ts`): `{ flatMxn: number }`, default `150`,
  IVA included, validated `0 ≤ flatMxn ≤ 10000`. Stored in the existing
  append-only `settings_version` JSON (defaults fill older rows), so no
  migration for it.
- `/admin/ajustes` gets an "Envío" card: "Precio de envío (IVA incluido)".

### `shippingQuote`

`src/lib/shipping/quote.ts`, pure:

```ts
export const POSTAL_CODE_RE = /^\d{5}$/;
export function isPostalCode(value: unknown): value is string;
/** Shipping price in MXN, IVA included; null when the CP is invalid. */
export function shippingQuote(postalCode: string, settings: ShippingSettings): number | null;
```

Today it returns `settings.flatMxn` for any valid CP. CP-based pricing later
replaces its body only.

### Price parts

- `PriceParts` gains `shipping` (before IVA, default 0 in every existing
  constructor). `partsWithShipping(parts, shippingGrossMxn)` adds a gross
  shipping amount: `shipping = round2(gross / (1 + IVA_RATE))`,
  `iva += round2(gross - shipping)`, `total += gross`, so the rows still add
  up in centavos.
- `PriceLines` shows "Envío" between "Cargo por trabajo" and IVA when
  `shipping > 0`.

### Order columns

Migration (add-only) on `order`:

| Column | Type | Meaning |
| --- | --- | --- |
| `fulfillment` | text, exists | `pickup` (default) or `shipping` |
| `shipping_centavos` | integer not null default 0 | charged for shipping, IVA incl. |
| `shipping_postal_code` | text | the CP we priced |
| `shipping_address` | jsonb | `{ name, line1, line2, city, state, postalCode, country }` from Stripe (a colonia goes in `line2`; the phone stays in `order.phone`, from the existing phone collection) |
| `carrier` | text | set when marked shipped |
| `tracking_number` | text | set when marked shipped |

`order.total_centavos` includes shipping. `OrderRecord` gains `fulfillment`,
`shippingCentavos`, `shippingPostalCode`, `shippingAddress`, `carrier`,
`trackingNumber`. A check constraint keeps `fulfillment in ('pickup',
'shipping')`.

## Checkout and payment

- `startCheckout(delivery)` takes `{ method: "pickup" } | { method:
  "shipping"; postalCode: string }`, validated with zod. For shipping it
  re-prices with `shippingQuote` and the current settings (never a price from
  the browser); an invalid CP returns `{ ok: false, error: "postal-code" }`.
  `MAX_CHECKOUT_CENTAVOS` applies to products + shipping.
- The order row stores `fulfillment`, `shipping_centavos`,
  `shipping_postal_code`; `total_centavos` = lines + shipping.
- Stripe session: as in "Stripe Checkout" above; also `metadata.fulfillment`.
- `handleCheckoutEvent`: the amount check compares `session.amount_total`
  with `order.totalCentavos` (already includes shipping). On `paid` it also
  stores `shipping_address` from `session.collected_information.shipping_details`
  (name + address; the phone is already stored from `customer_details`). This applies to both the webhook
  and the order page's `confirmWithStripe`, which share the handler.
- **CP mismatch**: if the address's postal code differs from
  `shipping_postal_code`, the order is still accepted (the customer has paid).
  The admin order page shows "CP de la dirección (X) distinto al cotizado
  (Y). Revisa el costo de envío." (`postalCodeMismatch(order)`, pure). With
  the flat price it can't change the charge; it matters once prices vary.

## Admin

- **Board card**: a badge "Envío · CP 64000" or "Recoger".
- **Stage labels by delivery type**: `stageLabel(stage, fulfillment)` in
  `stages.ts`; `ready` is "Listo para recoger" (pickup) or "Enviado"
  (shipping); everything else unchanged. Used by the board column for each
  card's button, the status card, the order timeline and emails. The board's
  third column is titled "Listo / Enviado".
- **Next-step label**: from `in_production`, "Marcar como listo" (pickup) or
  "Marcar como enviado" (shipping).
- **"Marcar como enviado"** opens a dialog (vendored `dialog`) with
  "Paquetería" and "Número de guía", both optional, then advances. The
  server action `advanceOrder(orderId, expected, shipment?)` stores them on
  the order in the same statement as the stage move (only for shipping orders
  moving into `ready`). From the board, the button opens the same dialog.
- **Order detail**: an "Entrega" card with the method, address, phone,
  carrier/tracking, and the CP-mismatch warning when it applies.

## Emails

- Shop new-order email and customer confirmation: an "Entrega" section —
  "Recoger en Monterrey" or the shipping address — and "Envío" in the totals.
- Customer stage email for `ready`: pickup as today ("Tu pedido está listo");
  shipment "Tu pedido {label} va en camino", with carrier and tracking when
  given.

## Errors

- Invalid or missing CP when shipping is chosen: the cart disables "Pagar";
  `startCheckout` refuses (`postal-code`) if one gets through.
- Settings unreadable at checkout: refused as today (`getSettingsStrict`).
- Stripe address missing on a shipping order (shouldn't happen with address
  collection on): the order is still marked paid; the admin "Entrega" card
  says "Sin dirección: revisa el pago en Stripe".

## Testing

- Unit: `shippingQuote` / `isPostalCode`; `partsWithShipping` rows add up
  to the total; `PriceLines` row; Stripe session params for pickup and
  shipping (`build.ts`); `handleCheckoutEvent` storing the address, accepting
  a total with shipping, and `postalCodeMismatch`; `stageLabel`; settings
  schema default and limits; customer and shop email content for both
  methods.
- E2E (local, staging DB): the cart switches to Envío, needs a CP, and the
  total rises by $150; the admin marks a seeded shipping order "Enviado"
  with a tracking number from the board, and the customer's order page shows
  it. The Stripe payment itself stays out of e2e (as today).

## Out of scope

- CP-based or weight-based pricing (only the `shippingQuote` seam).
- Free-shipping thresholds, multiple carriers or speeds.
- Saved addresses on the account.
- The SEPOMEX postal-code catalog (auto-filling colonia/state).
- Carrier integrations (labels, live tracking).
