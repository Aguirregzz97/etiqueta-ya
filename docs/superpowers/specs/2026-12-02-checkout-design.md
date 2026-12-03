# Checkout with Stripe — Design

Follows the cart (`2026-12-02-cart-design.md`) and design editing
(`2026-12-02-design-editing-design.md`). Next after this: "Mis pedidos" and the
admin panel.

## Goal

A customer pays for their cart directly from `/carrito`, as a guest or signed
in, on Stripe's hosted Checkout page. Every checkout leaves an order in our own
database (Stripe only moves the money), and the shop gets an email with
everything needed to print the order, including staff-only links to the design
files.

## Decisions

- **Stripe Checkout, hosted** (`checkout.stripe.com`). Embedded Checkout is a
  later, mostly client-side change.
- **Pickup only.** No address or shipping charge; the cart and order pages say
  shipping is arranged by contacting us. Shipping is a later addition
  (`order.fulfillment` already exists for it).
- **Unpriced lines stay behind.** Checkout pays the priced lines only; lines
  with "Precio por confirmar" stay in the cart.
- **Guests can pay.** Stripe collects email and phone.
- **Orders live in our database**, with prices frozen at payment time.
- **The webhook decides what is paid**, never the success redirect.
- **Development keys:** a personal Stripe test account (country Mexico) for
  Preview and Development; the company's live keys go only in Production when
  available. Nothing is created in the Stripe catalog (lines use `price_data`),
  so switching accounts means only new keys, a new webhook endpoint and the
  same dashboard settings (payment methods, branding, receipts).

## Flow

1. `/carrito`'s button reads **"Pagar $X"** (or **"Pagar N productos"** when
   some lines are unpriced, with a note that those stay in the cart). It is
   disabled when no line is priced or the cart isn't ready.
2. The browser calls the server action `startCheckout(guestItems?)`. Guests
   send their localStorage items; for signed-in customers the server ignores
   the argument and reads `cart_item`.
3. The server, for the priced lines:
   - parses each item with the kind registry;
   - for custom labels, requires a new-shape design (`designFileId`) that the
     requester may use and whose upload finished (legacy inline designs can't
     be checked out: "Vuelve a subir este diseño");
   - recomputes each unit price at the current exchange rate;
   - inserts `order` (`pending`) and its `order_line` rows in one `db.batch`;
   - creates a Checkout Session and stores its id on the order.
4. The action returns the session URL; the browser navigates to it.
5. Stripe returns to `/pedido/<orderId>`, or
   to `/carrito` on cancel.

### Checkout Session

- `mode: "payment"`, `currency: "mxn"`, `locale: "es-419"`.
- `line_items`: one per order line, `price_data: { currency: "mxn",
  unit_amount: <centavos>, product_data: { name: title, description:
  details } }`, `quantity`. Amounts are IVA-inclusive (no Stripe Tax).
- `payment_method_types: ["card"]`. Cards only: payment is immediate. Delayed
  methods such as OXXO are deliberately not offered.
- `phone_number_collection: { enabled: true }`; `customer_email` prefilled for
  signed-in users.
- `metadata.orderId` and `client_reference_id` = order id.
- `expires_at`: 24 hours (Stripe's maximum).
- Stripe's idempotency key = order id, so a retried create can't make two
  sessions.

### Unit price in centavos

`Math.round(unitPriceMxn * 100)`. The order total is the sum of
`unit_amount × quantity` per line, the same arithmetic Stripe uses, so our
total and Stripe's `amount_total` match exactly; the webhook checks they do.

## Webhook `/api/stripe/webhook`

- Reads the raw body, verifies the signature with `STRIPE_WEBHOOK_SECRET`
  (400 on failure), and handles:

| Event | Transition |
| --- | --- |
| `checkout.session.completed`, `payment_status: "paid"` | `pending` → `paid` |
| `checkout.session.completed`, `payment_status: "unpaid"` (delayed methods; not enabled) | `pending` → `awaiting_payment` |
| `checkout.session.async_payment_succeeded` | `awaiting_payment` → `paid` |
| `checkout.session.async_payment_failed` | `awaiting_payment` → `canceled` |
| `checkout.session.expired` | `pending` → `canceled` |

- Each transition is one `UPDATE … WHERE id = ? AND status = <expected>`;
  zero rows updated means already handled, and the route returns 200. So
  Stripe's retries and duplicate deliveries are harmless.
- Before marking paid, the order's `total_centavos` must equal the
  session's `amount_total` and the currency must be `mxn`; otherwise the order
  is left as is, the mismatch is logged, and the route returns 200 (staff
  resolve it in the Stripe dashboard).
- The completed session fills `email`, `name` and `phone` from
  `customer_details`, plus `stripe_payment_intent_id`.
- **On paid:** remove the order's source lines from the signed-in owner's
  `cart_item` (by the cart line ids stored on `order_line`), then send the shop
  email.
- Unknown events → 200 and ignored. Handler errors → 500, so Stripe retries.

## Tables

`order` (named `"order"` in SQL; table name `order`, quoted by Drizzle):

| Column | Type |
| --- | --- |
| `id` | text, primary key (UUID) |
| `number` | integer identity starting at 1001, unique — shown as `EY-1042` |
| `status` | text, not null — `pending` \| `awaiting_payment` \| `paid` \| `canceled` (check constraint) |
| `owner_user_id` | text, null, FK `user.id` on delete set null |
| `owner_guest_id` | text, null |
| `email`, `name`, `phone` | text, null — from Stripe |
| `total_centavos` | integer, not null — IVA included |
| `currency` | text, not null, default `mxn` |
| `fulfillment` | text, not null, default `pickup` |
| `stripe_session_id` | text, null, unique |
| `stripe_payment_intent_id` | text, null |
| `notified_at` | timestamp, null — shop email sent |
| `created_at` | timestamp, not null, default now() |
| `paid_at` | timestamp, null |

Check: exactly one of `owner_user_id` / `owner_guest_id` is set at creation
(the user FK may later become null if the account is deleted, so the check is
"not both set"). Indexes on both owner columns and on `status`.

`order_line`:

| Column | Type |
| --- | --- |
| `id` | text, primary key (UUID) |
| `order_id` | text, not null, FK `order.id` on delete cascade |
| `position` | integer, not null |
| `cart_line_id` | text, not null — the cart item it came from |
| `kind` | text, not null |
| `config` | jsonb, not null — frozen copy |
| `title` | text, not null |
| `details` | jsonb, not null — the description lines shown |
| `quantity` | integer, not null |
| `unit_centavos` | integer, not null — IVA included |
| `design_file_id` | text, null, FK `design_file.id` (no cascade) |

Indexes on `order_id` and `design_file_id`. Only adds tables, so it is
backward-compatible.

## Order page `/pedido/[id]`

- Owner-only, same rule as design files (session user or `ey_guest` cookie);
  anyone else gets the not-found page.
- Shows "¡Gracias! Pedido EY-1042", the lines, total, and status:
  - `pending` (webhook not arrived yet): "Confirmando tu pago…", refreshing
    every few seconds for up to a minute;
  - `awaiting_payment` (only with delayed methods, none enabled): "Tu pago
    está en proceso. Te avisaremos cuando se confirme.";
  - `paid`: pickup text ("Te contactaremos para coordinar la entrega." until
    the owner provides the pickup address);
  - `canceled`: "Este pedido se canceló." with a link back to the cart.
- On load, a guest's localStorage cart drops the lines whose ids appear in
  the order (once the order is `paid` or `awaiting_payment`). Signed-in carts
  are cleaned by the webhook.
- The `ey_guest` cookie is kept for guests (it's how they see this page).

## Shop email

- **Resend**, provisioned through the Vercel Marketplace (`RESEND_API_KEY`).
- Sent once per order when it becomes `paid`, to `ORDER_NOTIFY_EMAIL`, from
  `ORDER_FROM_EMAIL` (`onboarding@resend.dev` until a domain is verified).
- Subject `Nuevo pedido EY-1042 · $1,234.00`. Body (plain HTML): customer
  name, email, phone; "Recoger en tienda"; each line's title, details,
  quantity and price; a link per design file to
  `<site>/api/design-files/<id>` (staff-only); total; link to the Stripe
  payment.
- Sets `notified_at` after a successful send (`WHERE notified_at IS NULL`, so
  a retried webhook can't send twice once it succeeded). A failed send is
  logged and does not fail the webhook; `notified_at` stays null for a later
  "resend" in the admin panel.

## Staff access to design files

`/api/design-files/[id]` and `/thumbnail` also allow a signed-in user whose
role is `staff` or `owner` when the file is referenced by an `order_line`
whose order is `paid` or `awaiting_payment`. Staff can't open files never
ordered. Everyone else still gets 404.

## Customer receipt

Stripe's own receipt email (dashboard: Settings → Customer emails →
"Successful payments"). No EtiquetaYa customer email in this step.

## Errors

- **Cart problems at checkout** (unknown product, unusable or legacy design):
  no order or session is created; the action returns which lines failed and
  the cart shows "Algunos productos de tu carrito necesitan revisión." with a
  per-line message. Lines are not dropped silently.
- **No priced lines:** the button is disabled; the action also refuses.
- **Stripe error or missing key:** the pending order is marked `canceled`;
  "No pudimos iniciar el pago. Intenta de nuevo."
- **Customer abandons Stripe:** the session expires (24 h) → `canceled`; the
  cart was never changed.
- **Two tabs, two payments:** two orders; refunds through the Stripe
  dashboard.
- **Price changed since the cart loaded** (exchange rate): Stripe charges the
  server's amount, which the customer sees on Stripe's page before paying.

## Env vars

`STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (set),
`STRIPE_WEBHOOK_SECRET` (local: from `stripe listen`; Preview and Production:
from the endpoint created in the dashboard), `RESEND_API_KEY`,
`ORDER_NOTIFY_EMAIL`, `ORDER_FROM_EMAIL`. Production stays without Stripe keys
until the company's live keys arrive; checkout then shows "No pudimos iniciar
el pago".

## Testing

- Unit: centavos and totals from cart lines (unpriced skipped); line-item
  building; status transitions (expected status, duplicates, total mismatch);
  staff access rule (staff + ordered, staff + not ordered, customer, owner).
- Webhook route: signed fixtures through `stripe.webhooks.generateTestHeaderString`
  for each event, including a repeat.
- e2e: cart with a priced line → "Pagar" → lands on `checkout.stripe.com`
  (local only, needs keys; skipped in CI). Order page 404 for a stranger.
- Manual: card `4242 4242 4242 4242` end to end with `stripe listen`; a
  declined card; shop email arrives with working staff links.

## Out of scope

Shipping, quotes for unpriced items, "Mis pedidos", the admin panel and the
email resend button, refunds from our site, facturas (CFDI), an EtiquetaYa
customer email, Embedded Checkout, cleaning up canceled orders.
