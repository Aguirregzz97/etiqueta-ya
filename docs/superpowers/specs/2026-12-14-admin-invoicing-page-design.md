# Admin invoicing page redesign (`/admin/facturacion`)

Goal: staff see at a glance how each month is invoiced, which months need
them, and can download any invoice, alone or all of a month.

- **Month picker** on top: a year switcher (‹ 2026 ›) and that year's 12
  months in a grid (6 a row on desktop, 4 on tablets, 3 on phones; no
  sideways scroll; months to come are shown but can't be picked), each
  with one mark: "en curso" (current month), ▲ (something to do: a global
  due, failed or unanswered, an order with billing data and no invoice
  after 2 minutes, a failed or unanswered invoice, an order left out of an
  issued global), ✓ (all invoiced), "contador" (the accountant's global:
  before Ajustes' "El panel la emite desde" or with it off), "sin ventas".
- **Summary cards**, each a count + total and a filter for the table
  (plus "Todos"): Facturas propias (valid or stamping), En la global (issued
  or still to go in it), Por facturar (billing data, no invoice), Con
  problema (failed, no answer after a minute, left out of an issued global).
- **Factura global card**: a status badge (Emitida, Por emitir, Se emite el
  1 de …, Timbrando…, Sin respuesta, No se timbró, La hace tu contador, Sin
  ventas para la global), one line, its action (Emitir / Reintentar) or its
  PDF and XML.
- **Table**: Pedido · Entregado · Total · Factura (badge with folio) ·
  PDF / XML for own invoices, "Resolver →" (the order page's Factura card,
  `#pago`) for Por facturar and Con problema. Rows become cards on phones.
  Fixing stays on the order page.
- **Downloads**: "Descargar" menu (PDF + XML, Solo PDF, Solo XML), each a
  ZIP of the month's valid invoices (own and global, by `invoice.month`),
  from the staff-only `/api/admin/facturacion/[mes]/facturas.zip?tipo=`
  (fflate, a few Facturapi downloads at a time). No CSV.
- Pure, unit-tested `invoiceStateOf()` (row category and badge) and
  `monthMark()` (pill) in `src/lib/invoicing/month-view.ts`; one query for
  the year's months (`ordersDeliveredBetween`). Pending banner unchanged;
  test ids `invoicing-month`, `global-card`, `issue-global`,
  `invoicing-table` kept.
