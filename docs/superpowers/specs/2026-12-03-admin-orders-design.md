# Admin panel for orders — Design

Follows checkout (`2026-12-02-checkout-design.md`). Today a paid order only
reaches the shop as an email; this gives staff a place to see orders, move
them through production, and keep customers informed. It also fixes deleting
a user who has ordered designs.

## Goal

Staff (`role` `staff` or `owner`) open `/admin/pedidos`, see paid orders by
work stage, open one, move it forward one step at a time, and every step
emails the customer. The customer's `/pedido/[id]` page shows the same step.

## Decisions

- **Inside this app, at `/admin`.** Server components read, server actions
  write; every page and action checks the role on the server. Staff and owner
  have the same powers.
- **Work stage is separate from payment status.** `order.status` keeps
  meaning payment (`pending | awaiting_payment | paid | canceled`); the new
  `order.stage` tracks the work and only matters once `status = 'paid'`.
- **Stages:** `new` → `in_production` → `ready` → `delivered`, plus
  `refunded` reachable from any of them.
- **Forward one step, undo one step.** "Siguiente" sends that step's email;
  "Deshacer" goes back one step and sends nothing.
- **Refunds happen in Stripe's dashboard.** "Marcar reembolsado" is a manual
  label: no money moves from our site and no email is sent (Stripe sends its
  own refund receipt).
- **The customer gets an email for every step**, including a confirmation
  right after payment. Emails are best-effort: a failed send never undoes or
  blocks a stage change, and the panel can resend it.
- **Until a domain is verified in Resend**, `onboarding@resend.dev` only
  delivers to the account owner's address, so customer emails will show as
  "No enviado" for everyone else. Verifying the domain and setting
  `ORDER_FROM_EMAIL` makes them work with no code change.

## Data

### `order.stage`

| Column | Type |
| --- | --- |
| `stage` | text, not null, default `'new'` — `new` \| `in_production` \| `ready` \| `delivered` \| `refunded` (check constraint `order_stage_valid`) |

Index on `stage`. Existing rows get `new`. Labels:

| Value | Spanish |
| --- | --- |
| `new` | Nuevo |
| `in_production` | En producción |
| `ready` | Listo para recoger |
| `delivered` | Entregado |
| `refunded` | Reembolsado |

### `order_event`

One row per stage change; it is the order's history and the record of which
customer emails were sent.

| Column | Type |
| --- | --- |
| `id` | text, primary key (UUID) |
| `order_id` | text, not null, FK `order.id` on delete cascade |
| `kind` | text, not null — `paid` \| `advance` \| `undo` \| `refund` (check constraint) |
| `stage` | text, not null — the stage the order moved to |
| `from_stage` | text, null — the stage it left (null for `paid`) |
| `by_user_id` | text, null, FK `user.id` on delete set null — null when the system wrote it |
| `email_sent_at` | timestamp, null |
| `email_error` | text, null — short error message only, never keys or email bodies |
| `created_at` | timestamp, not null, default now() |

Index on `order_id`. Only `paid` and `advance` events have an email; `undo`
and `refund` events never do.

### Stage machine (`src/lib/orders/stages.ts`, pure)

- `nextStage(stage)`: `new→in_production→ready→delivered`; none after
  `delivered` or `refunded`.
- `undoTarget(order, lastEvent)`: one step back among the four main stages
  (none from `new`); from `refunded`, the `from_stage` of the latest
  `refund` event.
- `canRefund(stage)`: any stage except `refunded`.

Every change is one `UPDATE "order" SET stage = <to> WHERE id = ? AND status
= 'paid' AND stage = <expected>` followed by the `order_event` insert, in one
`db.batch`. Zero rows updated means someone else changed it first: nothing
is inserted and no email is sent.

### Deleting a user

`design_file.owner_user_id` becomes `ON DELETE SET NULL` (was cascade), and
the check `design_file_one_owner` becomes "not both set" (like `order`).
Deleting a customer then keeps their ordered design files (staff still reach
them through the order) and leaves unordered ones ownerless and unreachable.
Blob cleanup for deleted users stays out of scope (blobs are already left
behind today).

## Webhook change

When an order becomes `paid` (after the existing shop email succeeds):

1. Insert the `paid` event (`stage: 'new'`) if the order has none. Retried
   webhooks find it and reuse it.
2. If that event's `email_sent_at` is null, send the confirmation email and
   set `email_sent_at` (`WHERE email_sent_at IS NULL`), or store
   `email_error` on failure.
3. A failed customer email does **not** fail the webhook (only the shop email
   does, as today).

## Admin screens

### Access

`requireStaff()` (server) reads the session; anyone who is not `staff` or
`owner` gets `notFound()`, signed in or not. Server actions call it first and
take only an order id (and, for resends, an event id) from the client. The
header's account menu shows "Pedidos (admin)" for staff.

### `/admin/pedidos`

- Tabs with counts: **Nuevos · En producción · Listos · Entregados ·
  Reembolsados** (by `stage`, only `status = 'paid'`). Default: Nuevos.
- Rows: `EY-1042`, customer name, paid date (relative, full date in
  `title`), number of products, total, and a red "Correo no enviado" badge
  when any of the order's `paid`/`advance` events has no `email_sent_at`, or
  `notified_at` is null.
- Newest paid first. Entregados and Reembolsados show 50 at a time with
  "Ver más".
- Search (query param `q`): order number (`1042` or `EY-1042`), name, email
  or phone, across all stages.
- `pending`, `awaiting_payment` and `canceled` orders are not listed.

### `/admin/pedidos/[id]`

- **Header:** `EY-1042`, a stepper (Nuevo → En producción → Listo para
  recoger → Entregado, or a "Reembolsado" badge), and actions:
  - primary: "Pasar a <next stage>" (sends that step's email);
  - "Deshacer" and "Marcar reembolsado", each with an inline confirm (no
    browser dialogs).
- **Cliente:** name, email (`mailto:`), phone, WhatsApp link
  (`https://wa.me/<digits>`, adding `52` to 10-digit Mexican numbers),
  "Recoger en tienda".
- **Productos:** title, details, quantity, unit price and line total; design
  thumbnail and "Descargar diseño" through `/api/design-files/<id>` (staff
  access already exists).
- **Pago:** total, paid date, "Ver en Stripe" link to the payment
  (test-mode path when the key is a test key).
- **Historial:** each event with its stage, kind, who (name or "Sistema") and
  when, and its email state: "Correo enviado", "No enviado · Reenviar" or
  "Sin correo" (undo/refund). A "Correo a la tienda" row with its own
  "Reenviar" when `notified_at` is null.
- Orders that are not `paid` → not found.

### Actions (`src/lib/orders/admin-actions.ts`)

| Action | Effect |
| --- | --- |
| `advanceOrder(orderId, expectedStage)` | guarded update + `advance` event, then send that stage's email |
| `undoOrder(orderId, expectedStage)` | guarded update + `undo` event, no email |
| `refundOrder(orderId, expectedStage)` | guarded update + `refund` event, no email |
| `resendCustomerEmail(eventId)` | sends again if `email_sent_at` is null (guarded update after the send) |
| `resendShopEmail(orderId)` | the existing shop email, if `notified_at` is null |

Each returns `{ ok: true }`, `{ ok: false, reason: "stale" }` ("Este pedido
cambió. Recarga para ver su estado."), or `{ ok: false, reason: "email" }`
(stage saved, email not sent). Pages revalidate after each action.

## Customer side

- `/pedido/[id]`, when `paid`: the same stepper with the current stage,
  instead of today's fixed text. `ready`: "Tu pedido está listo. Te
  contactaremos para coordinar la entrega." `refunded`: "Este pedido fue
  reembolsado."
- **Emails** (`src/lib/orders/customer-email.ts`): one template, same table
  layout and D · Confianza colors as the shop email, HTML plus plain text:

| Stage | Subject |
| --- | --- |
| `new` (confirmation) | Recibimos tu pedido EY-1042 |
| `in_production` | Tu pedido EY-1042 está en producción |
| `ready` | Tu pedido EY-1042 está listo |
| `delivered` | Tu pedido EY-1042 fue entregado |

  Body: heading, one-line message, the line summary (confirmation only:
  title, quantity, price, total), and a "Ver mi pedido" button to
  `<site>/pedido/<id>`. Sent to `order.email`, from `ORDER_FROM_EMAIL`.
  A guest opening the link on another device gets the not-found page (the
  page needs their `ey_guest` cookie); signed order links are later work.

## Errors

- **Concurrent clicks:** the guarded update matches nothing → `stale`,
  nothing inserted, no email; the page shows the message and refreshes.
- **Customer email fails:** the stage change stands; `email_error` is stored;
  the panel offers "Reenviar". The button disables while sending and the
  send is skipped once `email_sent_at` is set; two truly simultaneous
  resends can still send twice (accepted, like the shop email).
- **Shop email resend fails:** error message; `notified_at` stays null.
- **No `RESEND_API_KEY`:** stage changes work; emails are stored as not sent
  with `email_error` "Correo no configurado".
- **No `order.email`:** same as a failed send, "Sin correo del cliente".
- **Non-staff calling an action:** not found; nothing changes.

## Testing

- **Unit:** stage machine (next/undo for every stage, refund from every
  stage, undo of a refund, invalid moves); customer email builder per stage
  (subject, order link, HTML escaping, single-quoted font names); WhatsApp
  number formatting; webhook — `paid` event and confirmation email after the
  shop email, failed customer email still 200, a replay doesn't send again.
- **DB-level** (against the test database branch): guarded stage update
  including two concurrent updates (exactly one wins);
  `findViewableDesignFile` for staff; deleting a user with a paid order and
  a design succeeds and keeps the file.
- **e2e:** `/admin/pedidos` is not found for a guest and for a customer; a
  staff user sees a seeded paid order, advances it, the customer's
  `/pedido` page shows the new stage, and undo moves it back.
- **Manual:** pay with `4242 4242 4242 4242`, step the order through every
  stage, and receive each email at the Resend account's address.

## Out of scope

Refunds through the Stripe API, detecting refunds from Stripe webhooks,
signed order links for guests, "Mis pedidos", the pickup address, shipping,
blob cleanup for deleted users, separate staff/owner permissions, staff
notes on orders.
