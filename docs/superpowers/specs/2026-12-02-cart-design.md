# Cart — Design

Step 2 of the accounts work (step 1: auth, see `2026-12-02-auth-design.md`).
Later steps, each with its own spec: checkout and orders, saved designs and
quotes, admin panel.

## Goal

Anyone can add products to a cart without signing in. Guests keep their cart
in the browser; signed-in customers keep it in the database, and a guest cart
moves into the account on sign-in. The cart is built around an extensible
item shape so new product types (printers with options, custom laser labels,
…) are added as one module each, without changing the cart, the table or the
merge.

## Item shape

Every cart item, wherever it lives, has the same shape:

```ts
interface CartItem {
  id: string; // random (crypto.randomUUID()), set when added
  kind: ItemKind; // "digital-label" | "catalog"
  config: unknown; // validated by the kind's schema
  quantity: number; // integer 1–999
  addedAt: string; // ISO timestamp
}
```

The item stores what the customer chose, never a price. Later steps reuse the
shape: an order item copies a cart item's `kind` + `config`; a saved design
added to the cart copies its config into a new cart item.

### Kinds

Each kind is a module in `src/lib/cart/kinds/` exporting:

- `schema` — a zod schema for its `config`.
- `describe(config)` → `{ title: string; details: string[]; href?: string }`
  for the cart line.
- `price(config, ctx)` → unit price in MXN with IVA, or `null` for "Precio
  por confirmar". `ctx` carries the exchange rate (`ExchangeRate` from
  `src/lib/fx/banxico.ts`).
- `sameLine(a, b)` → whether adding `b` should raise the quantity of an
  existing line `a` instead of adding a new line.

`src/lib/cart/kinds/index.ts` is the registry (`kind → module`). All of
`src/lib/cart/` except storage is pure and unit-tested.

Initial kinds:

- **`catalog`** — `{ slug: ProductSlug; variantId: string }`. Covers every
  ready-made product in `src/lib/catalog/products.ts` (hojas láser, rollos
  térmicos, impresoras, software). The schema rejects unknown slug/variant
  pairs. Price is the variant's `priceMxn` (currently all `null`). `sameLine`:
  same slug and variant.
- **`digital-label`** — `LabelConfig` (`src/lib/configurator/types.ts`) plus
  `design: { pathname: string; fileName: string; format: DesignFormat;
  sizeBytes: number; widthPx?: number; heightPx?: number }`. Price is the
  existing `pricing.ts` quote total for the config at the current exchange
  rate; `quantity` multiplies it (quantity = number of identical runs). If the
  config no longer fits (e.g. a rule changed), the line shows "Precio por
  confirmar". `sameLine`: never — each label has its own file.

`zod` becomes a direct dependency (it is only transitive today).

## Storage

### Guest: localStorage

- Key `etiquetaya:cart:v1`, value `CartItem[]` as JSON.
- On read, every item is validated against its kind's schema; invalid or
  unknown items are dropped (never crash the page). A malformed value is
  treated as an empty cart.
- Changes in other tabs are picked up via the `storage` event.
- Access is wrapped in try/catch; if localStorage is unavailable the cart
  works in memory for the session.

### Signed in: `cart_item` table

| Column       | Type                                           |
| ------------ | ---------------------------------------------- |
| `id`         | text, primary key                              |
| `user_id`    | text, not null, FK `user.id` on delete cascade |
| `kind`       | text, not null                                 |
| `config`     | jsonb, not null                                |
| `quantity`   | integer, not null                              |
| `created_at` | timestamp, not null, default now()             |
| `updated_at` | timestamp, not null, default now()             |

Index on `user_id`. Defined in `src/lib/db/cart-schema.ts`, re-exported from
`schema.ts`, shipped through the normal migration flow (`pnpm db:generate` →
`pnpm db:migrate` on staging → production on deploy).

Server actions in `src/lib/cart/actions.ts`,
each requiring a session and re-validating input with the kind schemas:
`getCart`, `addItem`, `setQuantity`, `removeItem`, `mergeGuestCart`.

### Merge on sign-in

When the client sees a session and localStorage holds items, it calls
`mergeGuestCart(items)`. The server validates each item, applies them to the
account cart in order using `sameLine` (match → add quantities, capped at
999; no match → insert with a new id), and returns the merged cart. The
client then clears localStorage. If the call fails, localStorage is kept and
the merge retries on the next page load.

### Limits

At most 50 lines per cart (guest and account); adding beyond that shows a
message. Quantity is clamped to 1–999.

## Design files (Vercel Blob)

- A private Vercel Blob store, provisioned through Vercel. Production uses
  its own store; Preview and Development share a second store (mirroring the
  Neon production/staging split). `BLOB_READ_WRITE_TOKEN` per environment.
- When a digital label is added, the browser uploads the file directly to
  Blob (client upload; files can be up to `MAX_FILE_BYTES` = 50 MB, beyond
  server-action body limits). The token route `src/app/api/designs/upload/
  route.ts` only allows the configurator's accepted formats and
  `MAX_FILE_BYTES`, and stores under `designs/` with a random suffix. Guests
  may upload.
- The cart item keeps the blob `pathname` plus file metadata. The cart shows
  file name and format, not the artwork. Downloading files is for the future
  admin panel.
- Orphaned uploads (added, never ordered) are not cleaned up in this step.
- The configurator's sample design ("Diseño de ejemplo", no uploaded file)
  cannot be added; the button asks for a file first.

The private-store client-upload API is to be confirmed against the current
`@vercel/blob` docs during planning; if private stores can't take client
uploads, fall back to a public store with unguessable pathnames and note it.

## Client state

`src/components/cart/cart-provider.tsx` — a client provider in the root
layout exposing `useCart()`: `items`, `count` (sum of quantities), `add`,
`setQuantity`, `remove`, `status`. It reads the session with `useSession`
and switches source: localStorage for guests, server actions for signed-in
users (optimistic update, rolled back with a message on failure). It runs the
merge when a session appears. Pages stay statically rendered.

## UI

- **Header:** cart icon (`ShoppingCart`) with a count badge, before the user
  menu, linking to `/carrito`; also in the mobile sheet. Badge hidden at 0;
  `aria-label` "Carrito, N productos".
- **Configurator:** an "Agregar al carrito" button beside the price summary.
  It uploads the design, adds the item, and shows an inline confirmation with
  a "Ver carrito" link. While uploading it shows progress and is disabled.
- **Catalog product pages:** the disabled "Agregar al carrito · Próximamente"
  button becomes a working "Agregar al carrito" for the selected variant,
  with the same confirmation.
- **`/carrito`:** lines with title, details, quantity control, remove, and
  line price or "Precio por confirmar"; a subtotal of priced lines with a
  note when some lines are unpriced; an empty state linking to the catalog;
  a disabled "Finalizar compra · Próximamente" button. The page fetches the
  exchange rate server-side and the cart itself renders client-side. noindex.

## Errors

- Upload fails → message, nothing added.
- Server action fails → message, cart unchanged (optimistic update rolled
  back).
- Invalid stored items → dropped silently.
- Merge fails → guest cart kept, retried next load.

## Testing

- Unit: each kind's `schema`, `describe`, `price`, `sameLine`; the merge
  function; localStorage parse/validate (malformed JSON, unknown kind,
  invalid config); line and quantity limits.
- e2e (guest): add a catalog variant → header badge shows 1 → `/carrito`
  lists it with "Precio por confirmar" → change quantity → remove → empty
  state.
- Manual: digital label upload and add; sign in with a guest cart and see it
  merge; signed-in cart persists across devices.

## Out of scope

Checkout, payments, orders, saved designs, quotes, admin panel, downloading
design files, orphaned-upload cleanup, stock, shipping, discounts.
