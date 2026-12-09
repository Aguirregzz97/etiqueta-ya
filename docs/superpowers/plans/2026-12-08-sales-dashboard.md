# Sales Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An owner-only `/admin/ventas` page: stat tiles with period comparison, sales over time chart, sales by product, and operations, modern and with short, smooth animations.

**Architecture:** Pure period math (`src/lib/sales/periods.ts`) and aggregation (`src/lib/sales/aggregate.ts`) over orders+lines read once per range (`src/lib/sales/report.ts`, server). The page is a server component reading `?periodo=`; client pieces animate numbers, bars and the chart (shadcn `chart` on Recharts 3). Checkout starts saving each custom line's job charge (`order_line.fixed_centavos`).

**Tech Stack:** Next.js 16, React 19, Drizzle/Neon, shadcn chart (Recharts 3), Vitest, Playwright.

Spec: `docs/superpowers/specs/2026-12-08-sales-dashboard-design.md`.

## Global Constraints

- Owner only: everyone else gets 404 (`requireOwner()`).
- Days in America/Monterrey. Periods `hoy | 7d | mes | mes-pasado | anio`, default `mes`.
- Sales = paid orders by `paid_at` in range, stage not refunded; refunds = refund events in range on orders still refunded. Before IVA = total / 1.16.
- Labels: "Para productos (digital)", "En hoja carta (láser)", "Tienda" (`staffLabel` from `src/lib/label-kinds.ts` for the first two).
- Motion: ≤ ~500 ms, ease-out `cubic-bezier(0.22, 1, 0.36, 1)`, no loops, off under `prefers-reduced-motion`.
- One y-axis on the chart; previous period dashed gray on the same axis; a table view.
- Migrations additive only. `src/components/ui/` vendored (add `chart` with the CLI, don't hand-write).
- **Git:** leave uncommitted (shipping workflow).
- Checks: `pnpm test`, `pnpm lint`, `pnpm format:check`, `npx tsc --noEmit`, `pnpm build`, `pnpm test:e2e`; `pnpm db:generate` + `pnpm db:migrate` (staging) for the column.

---

### Task 1: Periods

**Files:** `src/lib/sales/periods.ts`, `periods.test.ts`.

**Produces:**
```ts
export type PeriodId = "hoy" | "7d" | "mes" | "mes-pasado" | "anio";
export const PERIODS: { id: PeriodId; label: string }[]; // Hoy, Últimos 7 días, Este mes, Mes pasado, Este año
export interface Range { start: Date; end: Date } // [start, end) in UTC instants
export interface PeriodRanges { current: Range; previous: Range; bucket: "day" | "month"; label: string; previousLabel: string }
export function parsePeriod(value: unknown): PeriodId; // default "mes"
export function periodRanges(id: PeriodId, now: Date): PeriodRanges;
```
- Monterrey midnight: compute with `Intl.DateTimeFormat("en-CA", { timeZone: "America/Monterrey", … })` parts → local Y/M/D, then build the UTC instant of local midnight (Monterrey is UTC−6 all year since 2022: no DST; still derive the offset from Intl for safety).
- Rules from the spec table (this month vs same days of last month capped to its length; year vs same span last year; 7d = 6 full days + today; hoy vs yesterday same hours).
- Labels: "1 – 8 dic 2026", "1 – 8 nov 2026" (`es-MX`).
- [ ] Tests first (each preset at a fixed `now`, e.g. `2026-12-08T19:00:00-06:00`; "Este mes" on Mar 31 compares Feb 1–28/29; "Este año" on Jan 1; Monterrey midnight boundaries), then implement, then PASS. Leave uncommitted.

---

### Task 2: Record the job charge per line

**Files:** `src/lib/db/order-schema.ts`, `drizzle/` (generated), `src/lib/orders/types.ts`, `src/lib/orders/build.ts` (+ `build.test.ts`).

- [ ] Test: `buildOrderLines` gives digital/laser lines `fixedCentavos` = `toCentavos(parts.fixed)` (150 → 15000; waived → 0) and catalog lines `null`.
- [ ] Schema: `fixedCentavos: integer("fixed_centavos")` (nullable) on `orderLine`, comment "The job charge this line paid, centavos before IVA (0 = waived); null for catalog lines and lines from before it was recorded." `OrderLineDraft.fixedCentavos?: number | null`.
- [ ] `build.ts`: `fixedCentavos: item.kind === "digital-label" || item.kind === "laser-label" ? toCentavos(pricePartsOf(item, ctx)?.fixed ?? 0) : null`.
- [ ] `pnpm db:generate` → review SQL (one `ALTER TABLE ... ADD COLUMN "fixed_centavos" integer`) → `pnpm db:migrate` (staging). The insert in `server.ts` spreads the draft, so nothing else changes.
- [ ] Tests PASS. Leave uncommitted.

---

### Task 3: Aggregation

**Files:** `src/lib/sales/aggregate.ts`, `aggregate.test.ts`.

**Consumes:** `Range`, `PeriodRanges`.
**Produces:**
```ts
export interface SaleLine { kind: string; title: string; config: unknown; quantity: number; unitCentavos: number; fixedCentavos: number | null }
export interface SaleOrder { id: string; paidAt: Date; totalCentavos: number; fulfillment: "pickup" | "shipping"; stage: string; lines: SaleLine[] }
export interface RefundRow { orderId: string; at: Date; totalCentavos: number }
export interface Summary { salesCentavos: number; salesBeforeIvaCentavos: number; orders: number; averageCentavos: number | null; refunds: number; refundsCentavos: number }
export function summarize(orders: SaleOrder[], refunds: RefundRow[]): Summary;
export function buckets(orders: SaleOrder[], range: Range, bucket: "day" | "month"): { key: string; label: string; salesCentavos: number; orders: number }[]; // every day/month, zeros included, Monterrey dates
export function byKind(orders: SaleOrder[]): { kind: "digital" | "laser" | "tienda"; label: string; salesCentavos: number; orders: number }[]; // largest first
export function topProducts(orders: SaleOrder[], n = 5): { name: string; kindLabel: string; orders: number; units: number; unitWord: string; salesCentavos: number }[];
export function operations(orders: SaleOrder[]): { shipping: number; pickup: number; charged: number; chargedCentavos: number; waived: number; unknown: number };
export function change(current: number, previous: number): { pct: number | null; dir: "up" | "down" | "same" };
```
- Sales per line = `unitCentavos × quantity` (IVA incl.); order totals include shipping.
- Product names: digital `MATERIALS` label + `LAMINATES` short ("mate"/"brillante"/"sin laminar") + `W × H in` (from config; `formatInches`); laser `${perSheet} por hoja · ${B/N|a color}`; Tienda `product.name` + variant label. Units: digital/laser `config.labels × quantity` ("etiquetas"); Tienda `quantity` ("paquetes"/"piezas").
- [ ] Tests first for each function (refunded orders excluded upstream; zero days present; unknown job charge counted), implement, PASS. Leave uncommitted.

---

### Task 4: Report (server) and owner guard

**Files:** `src/lib/sales/report.ts`, `src/lib/admin/staff.ts`.

- [ ] `requireOwner()`: `const staff = await getStaff(); if (!isOwner(staff)) notFound(); return staff;`.
- [ ] `getSalesReport(period: PeriodId, now = new Date())`: `periodRanges`, then for current and previous: one Drizzle query of paid orders with `paid_at` in `[start, end)` and `stage <> 'refunded'`, plus their lines (second query `inArray(orderLine.orderId, ids)`), mapped to `SaleOrder`; refunds: `order_event` kind `refund` with `created_at` in range joined to `order` with stage `refunded`. Open orders now: counts by stage `new | in_production | ready` (reuse `stageCounts()` from `src/lib/orders/admin.ts`). Returns `{ ranges, current: Summary, previous: Summary, series: buckets(current) zipped with buckets(previous) by index, byKind, topProducts, operations, open }`.
- [ ] Type-check. Leave uncommitted.

---

### Task 5: Page, chart and motion

**Files:** `src/app/admin/ventas/page.tsx`; `src/components/admin/sales/` — `period-chips.tsx`, `stat-tile.tsx`, `count-up.tsx`, `sales-chart.tsx` (client), `kind-bars.tsx`, `operations.tsx`; `src/components/ui/chart.tsx` (CLI); `src/app/globals.css` (chart colors); `package.json` (recharts via the CLI).

- [ ] `pnpm dlx shadcn@latest add chart` (adds `chart.tsx` and `recharts`); check `pnpm peers check` adds no new unmet peers.
- [ ] `globals.css`: set `--chart-1` (brand blue) and `--chart-2` (neutral gray for "periodo anterior") in light and dark (replace the default grays there).
- [ ] `count-up.tsx` (client): animates a number from its previous value (0 first) to the new one over 400 ms with requestAnimationFrame and the ease-out curve; formats with a passed formatter; shows the final value at once under `prefers-reduced-motion` (`useSyncExternalStore` on the media query) and on the server render.
- [ ] `stat-tile.tsx`: label, `<CountUp>` value (`text-3xl font-semibold tabular-nums`), the change chip (▲ green `text-emerald-700 dark:text-emerald-400` with `TrendingUpIcon`, ▼ `text-destructive` with `TrendingDownIcon`, "=" muted; "—" when previous is 0) fading in (`animate-in fade-in-0 duration-200 delay-300`), "vs $X" muted, an optional sub line.
- [ ] `period-chips.tsx` (client): links `?periodo=` with `scroll={false}` and `useTransition`-style pending (`useLinkStatus` or `router.push` in a transition) so old numbers stay while loading; active chip `bg-foreground text-background`, `transition-colors duration-200`.
- [ ] `sales-chart.tsx` (client): `ChartContainer` + Recharts `ComposedChart`: `Bar dataKey="current"` fill `var(--color-current)`, radius `[4,4,0,0]`, `maxBarSize={28}`, `animationDuration={450}` `animationEasing="ease-out"`; `Line dataKey="previous"` `strokeDasharray="4 4"` stroke `var(--color-previous)` `dot={false}` `animationDuration={450}`; one `YAxis` with compact MXN ticks (`$12k`), recessive grid (horizontal only), `ChartTooltip` with date, "Ventas", "Pedidos", "Periodo anterior"; `isAnimationActive` false under reduced motion. Header row: title "Ventas por día"/"por mes" and a legend (blue "Este periodo", gray dashed "Periodo anterior"); a "Ver tabla" toggle showing the same rows in a table. Empty: "Sin ventas en este periodo".
- [ ] `kind-bars.tsx`: ranked rows (label, a track with a fill whose width animates `transition-[width] duration-300 ease-out`, amount + orders), then the top products list.
- [ ] `operations.tsx`: two thin segmented bars (2 px gap between parts, widths animated the same way) with count pills, "sin dato" note when `unknown > 0`, and the open-orders pills linking to `/admin/pedidos`.
- [ ] `page.tsx`: `await requireOwner()`, `parsePeriod(searchParams.periodo)`, `getSalesReport`; layout: header (title "Ventas" + chips), range caption, KPI row (`grid gap-4 sm:grid-cols-2 lg:grid-cols-4`), chart card, two-column grid (Por producto | Operación). Cards `rise-in` with `--i` stagger (40 ms) and shortened duration (≤ 300 ms) via a `sales-rise` class in globals.css under the existing reduced-motion guard.
- [ ] `npx tsc --noEmit && pnpm lint` clean; look at it with `pnpm dev` in light and dark. Leave uncommitted.

---

### Task 6: Navigation, e2e, docs, suite

- [ ] Owner links: "Ventas" ghost button next to "Ajustes" on `/admin/pedidos` (only when `isOwner`), and "Ventas (admin)" in the user menu for owners (`ChartColumnIcon`).
- [ ] `e2e/admin.spec.ts`: owner sees `/admin/ventas` with the four tiles and the chart for a seeded paid order (amount appears in "Ventas"); "Mes pasado" chip changes the caption; staff → 404; customer → 404.
- [ ] CLAUDE.md: the dashboard (route, owner-only, periods and Monterrey days, what counts, `src/lib/sales/`, the chart component, motion rules) and `order_line.fixed_centavos`.
- [ ] Full suite green. Leave uncommitted.
