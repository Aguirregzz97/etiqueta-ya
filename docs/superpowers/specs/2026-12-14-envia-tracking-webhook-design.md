# Envia tracking: orders move on their own (`tracking.simple` webhook)

Goal: shipping orders with an Envia guía move to "Enviado" and "Entregado"
from Estafeta's scans, so staff don't move them by hand; real exceptions
still have a deliberate way out.

## Envia (docs.envia.com, Dec 2026)

- Webhook type 3 (`simpleTracking`, header `X-Webhook-Event:
  tracking.simple`), registered once with the account token:
  `POST https://queries.envia.com/webhooks` `{type_id: 3, url, active: 1}`
  (sandbox `queries.test.envia.com`). Signing secret: `auth_token` of
  `GET /webhooks`, or the panel; it can't be rotated (new webhook instead).
- Each call: `X-Webhook-Signature: v1=<hex HMAC-SHA256>` of
  `<X-Webhook-Timestamp>.<X-Webhook-Event>.<raw body>` with the secret;
  `X-Webhook-Id` (`shu-<shipment>-<status>`, same on retries); body
  `{type, created_at, data: {shipment_id, trackingNumber, carrier_name,
  status, status_description, location}}`. 8 s to answer 2xx; up to 8
  tries over ~3 minutes, then dropped.
- Tracking API (the sync button):
  `POST https://api.envia.com/ship/generaltrack/` `{trackingNumbers: [..]}`
  → `data[].status`, `shippedAt`, `deliveredAt`, `eventHistory[]` (`event`,
  `location`, `date`); errors come as 200 with `meta: "error"`.
- Status catalog: Created, Shipped, Delivered, Canceled, Information, N/A,
  Pending, Picked Up, Out for Delivery, Lost, Returned, Pickup at Office,
  Delivered at Origin, Damaged, Redirected, Out for Pickup, 1/2/3 delivery
  attempts, Return problem, Address error, Undeliverable, Delayed,
  Rejected, 1 pickup attempt, Partially Shipped, Partially Delivered,
  Delivery Attempt.

## Rules (pure, unit-tested: `src/lib/shipping/tracking.ts`)

- Each status maps to one effect:
  - **carrier has it** (Picked Up, Shipped, Out for Delivery, Redirected,
    Delayed, Pickup at Office, delivery attempts, Partially Shipped):
    the order goes to "Enviado" if it's in Nuevo or En producción.
  - **delivered** (Delivered): the order goes to "Entregado" if it's
    Nuevo, En producción or Enviado (one jump, one event, only the
    "entregado" email).
  - **problem** (Lost, Returned, Damaged, Delivered at Origin, Return
    problem, Address error, Undeliverable, Rejected, Partially Delivered,
    and Canceled while the label is live): no move; a red warning on the
    order (Avisos) and the board card.
  - **nothing** (Created, Pending, Information, N/A, Out for Pickup, 1
    pickup attempt, unknown): recorded only.
- Never backwards, never out of Entregado or Reembolsado, never on a
  canceled label or one that isn't the order's live label.

## Pieces

- `shipment_event` table: one row per Estafeta event (id = `X-Webhook-Id`,
  or `sync-<shipment>-<status>-<date>` from the sync), shipment, status,
  description, location, at. The primary key drops duplicates.
- `order_event` gains `source` ("estafeta" for automatic moves, null for
  staff) and `note` (the reason of a manual override).
- `/api/envia/webhook`: verifies the signature (`ENVIA_WEBHOOK_SECRET`,
  constant-time; refuses timestamps older than 10 minutes), finds the
  label by `shipment_id` then tracking number, stores the event, applies
  the rule through the same guarded `moveStage` (by Estafeta), answers 200,
  and sends emails and stamps the invoice in `after()`. Unknown labels and
  duplicates answer 200 (nothing to retry). A bad signature is 401.
- "Sincronizar con Estafeta" (order page, staff): asks `generaltrack` for
  the live label, stores the history and applies the latest status with
  the same rules.
- Order page and board, for shipping orders with a live label:
  - "Marcar como enviado / entregado" and the board drag for those steps
    are replaced by "Automático: se mueve cuando Estafeta escanee el
    paquete" and the latest event ("En tránsito · Monterrey · hace 2 h");
    "Pasar a producción" stays manual.
  - ⋯ → "Marcar como enviado/entregado manualmente…": a dialog with a
    required reason ("Lo entregamos en persona", "La paquetería no escaneó
    el paquete", "Otro" + note), stored in `order_event.note`.
  - The timeline shows "por Estafeta" or "(manual) · por <nombre> ·
    <motivo>".
  - Warnings: Estafeta problems (above); "Sin movimiento de Estafeta" when
    an order is Enviado with no event for 5 days (the overdue pickup
    already warns when nothing was picked up).
- Pickups and shipping orders without an Envia label stay as today.

## Setup (by hand, once, production)

- In Envia's panel (shipping.envia.com → Configuración → Desarrolladores →
  Webhooks) add `https://<production domain>/api/envia/webhook` with the
  type "v2 of on shipment status update" (`simpleTracking`), copy its
  signing secret into Vercel as `ENVIA_WEBHOOK_SECRET` (Production,
  sensitive) and redeploy. Preview stays without it (staging is behind
  Vercel's login, so Envia can't reach it); the sync button works there
  with the sandbox. Locally, `.env.local` has its own random secret for
  signed test calls.
- Tests: rules and signature in unit tests; the route with signed calls
  against the dev server (bad signature 401, repeat and unknown label 200,
  Picked Up → Enviado, Delivered → Entregado, no move back); the admin e2e
  covers the automatic card and the manual move with a reason. The real
  proof is the first Estafeta guía in production.
