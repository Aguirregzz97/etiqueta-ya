# Sales dashboard

A new owner-only page, **`/admin/ventas`** ("Ventas" in the admin header
next to "Pedidos"), with sales for a chosen period compared with the period
before. Staff and everyone else get 404 (the same owner check Ajustes uses
for editing).

## Periods

Chips: **Hoy · Últimos 7 días · Este mes · Mes pasado · Este año**
(`?periodo=hoy|7d|mes|mes-pasado|anio`, default `mes`). Each is compared
with the same span right before it:

| Period | Range | Compared with |
| --- | --- | --- |
| Hoy | today 00:00 → now | yesterday, same hours |
| Últimos 7 días | the last 7 full days + today | the 7 days before |
| Este mes | 1st 00:00 → now | the same days of last month (1 → same day, capped at its length) |
| Mes pasado | last month | the month before it |
| Este año | Jan 1 → now | the same span last year |

Days follow **America/Monterrey**. Under the chips: "1 – 8 dic 2026 ·
comparado con 1 – 8 nov 2026". Pure date math in
`src/lib/sales/periods.ts`, unit-tested (month ends, year start, leap
days).

## What counts

- **Sales**: orders with `status = 'paid'` whose `paid_at` is in the range
  and whose stage isn't `refunded`. Amounts are the stored centavos (IVA
  and shipping included); "antes de IVA" is `total / 1.16`.
- **Refunds**: refund events (`order_event.kind = 'refund'`) created in the
  range, on orders still `refunded`; their order totals.
- Everything is computed in TypeScript from one query per range (orders +
  lines), in `src/lib/sales/report.ts` (server) over pure aggregators in
  `src/lib/sales/aggregate.ts` (unit-tested).

## Sections

1. **Stat tiles** (KPI row): Ventas (IVA incluido, with "antes de IVA"
   under it) · Pedidos pagados · Ticket promedio · Reembolsos (count and
   amount, share of sales). The first three show the change vs the
   previous period ("▲ 18 %" in the success color with an up icon, "▼" in
   the destructive color, "=" muted; "—" when the previous period is 0)
   and the previous value.
2. **Ventas por día** (per month for "Este año"): columns for this period,
   the previous period as a dashed gray line on the same axis, one y-axis
   (MXN). Hover tooltip: date, sales, orders, previous. Built with the
   shadcn **chart** component (Recharts 3), vendored with
   `pnpm dlx shadcn@latest add chart`; colors from CSS variables
   (`--chart-*` set to the brand blue and a neutral gray in light and
   dark). A table view toggle ("Ver tabla") lists the same numbers.
3. **Por producto**: ranked horizontal bars, largest first — **Para
   productos (digital)**, **En hoja carta (láser)**, **Tienda** — with
   their sales; then the top 5 products as rows: digital by material +
   laminate + size ("BOPP blanco · mate · 3 × 2 in"), laser by format +
   print ("30 por hoja · a color"), Tienda by product + variant; each with
   orders and labels (digital/laser `config.labels`), sheets or packs.
4. **Operación**:
   - Entrega: thin segmented bar Envío vs Recoger, with counts;
   - Cargo por trabajo: thin segmented bar Cobrado vs Sin cargo
     ($1,500+), counts and the amount collected; custom lines from before
     this change have no record and show as "sin dato" (not in the bar);
   - En curso ahora: Nuevo · En producción · Listo/Enviado counts (all
     open orders, not the period), linking to `/admin/pedidos`.

Empty period: tiles show $0 / 0, the chart an empty state "Sin ventas en
este periodo".

## Look and motion

Modern and clean, in the admin's existing style: white cards with a thin
border and generous padding (`rounded-2xl`), the Archivo type scale, numbers
in `tabular-nums`, one accent (the brand blue) and neutral grays for
context; no gradients, no shadows beyond the existing `shadow-xs`. Works in
light and dark.

Motion is quick and purposeful — **everything finishes in under ~500 ms**,
eases out (`cubic-bezier(0.22, 1, 0.36, 1)`, the site's existing curve),
never loops, and is off under `prefers-reduced-motion`:

- **On load**: cards rise in with the existing `rise-in` (short stagger,
  ~40 ms apart, ≤ 300 ms each).
- **Numbers count up** from 0 (first load) or from the previous value
  (period switch) in ~400 ms; the ▲/▼ chip fades in after.
- **Chart**: columns grow from the baseline (~450 ms, Recharts
  `animationDuration`), the previous-period line draws in alongside; the
  tooltip follows the pointer with no delay.
- **Ranked and segmented bars** animate their width (~300 ms) when the
  period changes.
- **Period switch**: the chips update at once (the active chip slides with
  a ~200 ms transition); content updates in place (no full-page flash),
  with the previous numbers kept visible until the new ones arrive.

## Recording the job charge (checkout)

New nullable column `order_line.fixed_centavos` (integer, centavos before
IVA): the job charge the line paid, `0` when waived, null for catalog
lines and lines from before this change. `buildOrderLines` fills it from
the line's `PriceParts.fixed`. Additive migration (`pnpm db:generate`),
compatible with the code already live.

## Navigation and access

- Admin header: "Pedidos · Ventas · Ajustes" (Ventas only rendered for the
  owner).
- The page uses `requireOwner()` (new, next to `requireStaff()` in
  `src/lib/admin/staff.ts`; 404 for everyone else).

## Testing

- `periods.test.ts`: every preset's range and comparison, Monterrey day
  boundaries, month-length capping, year start.
- `aggregate.test.ts`: totals, before-IVA, average, refunds excluded from
  sales, per-kind split, top products, delivery split, job charge
  collected / waived / unknown, daily and monthly buckets (empty days
  included).
- `build.test.ts`: `fixedCentavos` recorded for custom lines (charge and
  waived), null for catalog lines.
- e2e: the owner sees `/admin/ventas` with tiles and the chart for a
  seeded paid order; staff and customers get 404; the period chips switch
  the range.

## Out of scope

Custom date ranges, CSV export, profit/margin (costs aren't stored per
order), per-customer stats, charts on other pages.
