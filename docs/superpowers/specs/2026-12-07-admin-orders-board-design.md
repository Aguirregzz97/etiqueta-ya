# Admin orders board

Date: 2026-12-07
Status: approved design, not yet implemented

## Problem

`/admin/pedidos` is a row of stage tabs (Nuevos, En producción, Listos,
Entregados, Reembolsados) that opens on "Nuevos", newest first. To see what
is waiting in production or for pickup, staff click through tabs; nothing
shows which orders are getting old; moving an order means opening it.

Staff use the page on a desktop in the shop, with a handful (under ~15) of
open orders at a time.

## Goal

Open `/admin/pedidos` and see at a glance every order that still needs work,
where it is in nuevo → producción → listo → entregado, which ones are getting
old, and move each one forward with one click.

## Design

### Board (default view of `/admin/pedidos`)

- Three columns, left to right: **Nuevos**, **En producción**, **Listo para
  recoger** (`STAGE_LABEL` for `new`, `in_production`, `ready`), each with its
  count in the header.
- Each column lists the paid orders in that stage, **oldest in the stage
  first**, so the top card is always the next thing to do.
- An empty column shows "Nada pendiente".
- The board shows every order in the three stages; it has no paging. If a
  column ever passes 100 cards, it shows the oldest 100 and a note with the
  total, linking to that stage's list view (`?etapa=<stage>`).

### Card

- Order number (`orderLabel`) · customer (`name ?? email ?? "Sin nombre"`).
- Product count · total (`formatCentavos`).
- **Age badge**: time in the current stage (`timeAgo`), colored by `ageTone`:

  | Stage           | Amber (`warn`) from | Red (`late`) from |
  | --------------- | ------------------- | ----------------- |
  | Nuevos          | 1 day               | 2 days            |
  | En producción   | 2 days              | 4 days            |
  | Listo p/recoger | 3 days              | 7 days            |

  Below amber it is green (`ok`). Calendar time, not business days.

- The "Correo no enviado" badge when `emailProblem` is true (same rule as the
  list today).
- **Next-step button**, labeled as in the status card (`NEXT_ACTION`):
  "Pasar a producción", "Marcar como listo", "Marcar como entregado". It calls
  the existing `advanceOrder(orderId, stage)` server action, so the customer
  email and the `order_event` row are exactly as when advancing from the
  order page.
- After the click: a toast for 10 s with the same wording and tones as the
  status card ("Movido a En producción. Le avisamos al cliente por correo.",
  or the warning "…El correo al cliente no se envió."), with **Deshacer**
  (`undoOrder`) and the same "Cambio deshecho…" text after undoing. The board refreshes (`router.refresh()`), so
  the card moves to its new column (or leaves the board when delivered).
- Clicking the card anywhere else opens `/admin/pedidos/<id>`. The button
  must not trigger that navigation.

### Around the board

- Above: the "Pedidos" title and the "Ajustes" link, as today.
- Below: links **Entregados (n)** and **Reembolsados (n)** to the existing
  list view (`?etapa=delivered`, `?etapa=refunded`), and the search box.
- **List view stays as it is** for any request with `etapa` or `q`
  (search results, the delivered/refunded history, and old bookmarks to
  `?etapa=new` etc.). It gets a "← Tablero" link back to `/admin/pedidos`.
- The order detail page's "← Pedidos" link goes to `/admin/pedidos` (the
  board) for orders in `new`, `in_production` or `ready`, and to
  `?etapa=<stage>` for delivered and refunded ones.

## Architecture

- **`ageTone(stage, since, now)`** — pure, in `src/lib/orders/board.ts`,
  with the thresholds table as a constant. Returns `"ok" | "warn" | "late"`.
  The board stages and their order (`BOARD_STAGES`) live there too.
- **`listBoardOrders()`** — in `src/lib/orders/admin.ts` (server-only).
  Paid orders whose stage is in `BOARD_STAGES`, with the `AdminOrderRow`
  fields plus `stageSince`: the `created_at` of the order's latest
  `order_event`, or `paid_at` when it has none. Sorted by `stageSince`
  ascending. Reuses the `lineCount` and `emailProblem` subqueries of
  `listAdminOrders` (extracted so both use one definition).
- **`OrderBoard`** — server component in `src/components/admin/order-board.tsx`:
  columns and cards, given the rows and `now`.
- **`BoardActions`** — client provider in
  `src/components/admin/board-actions.tsx` wrapping the board: owns the
  toast and runs `advanceOrder` / `undoOrder`. The toast lives here, not in
  the card, because a moved card remounts in its new column and would lose
  it. **`AdvanceButton`** (same file) is the card's button and calls the
  provider.
- **`useStageToast` / `StageToast`** — the toast state, timer, wording and
  undo logic now inside `OrderStatusPanel`, moved to
  `src/components/admin/stage-toast.tsx` and used by both
  `OrderStatusPanel` and `BoardActions`. `OrderStatusPanel`'s behavior is
  unchanged.
- **`/admin/pedidos/page.tsx`** — renders the board when there is no `etapa`
  and no `q`, otherwise the current list.
- No schema change, no migration, no new settings.

## Errors

- The order changed meanwhile (another staff member moved it): the action
  returns `stale`; the toast says "Este pedido cambió. Recarga para ver su
  estado." and the board refreshes (same as the status card).
- Network/server failure or expired session: the generic error toast, then a
  refresh (same as the status card).
- Customer email failed: the move still happens; the toast warns, as the
  status card does, and the card shows "Correo no enviado".

## Testing

- Unit (`src/lib/orders/board.test.ts`): `ageTone` at and around each
  stage's thresholds; `ok` for a fresh order.
- E2E (`e2e/admin.spec.ts`, local only, seeds staging rows): a seeded order
  appears in the Nuevos column; "Pasar a producción" moves it to En
  producción; "Deshacer" brings it back to Nuevos. Existing admin specs keep
  passing (they open orders by URL and the list by `?etapa=`).
- Before done: `pnpm test`, `pnpm lint`, `pnpm format:check`,
  `npx tsc --noEmit`, `pnpm build`, `pnpm test:e2e`.

## Out of scope

- Drag and drop between columns.
- Editable thresholds in `/admin/ajustes`.
- A phone-specific layout (the columns stack on narrow screens; nothing more).

## Revision (2026-12-07): one header for every view

After trying the board, the separate navigation of the board (links and
search under the columns) and the list (stage pills, "← Tablero") felt like
two pages. Replaced by one header on every view:

- Title; search and "Ajustes" at the top right.
- Underline tabs with counts: **En curso** (the board, default; count = the
  three open stages), **Entregados**, **Reembolsados** (lists, newest first,
  `?etapa=delivered|refunded`).
- A search replaces the content with "N resultados para “q” · ✕ Limpiar" and
  a list across all stages, each row with a stage badge; no tab is current.
- Removed: the five stage pills, "← Tablero", the links under the board.
  `?etapa=new|in_production|ready` shows the board. A column over 100 cards
  says "Mostrando los 100 más antiguos de N. Busca un pedido para encontrar
  los demás." (no link).

