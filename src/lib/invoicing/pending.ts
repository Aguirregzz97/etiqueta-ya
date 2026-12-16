// What the admin's invoicing warning says: closed months whose factura
// global staff still have to issue (from the month the app took it over),
// and delivered orders with billing data still without their invoice. Pure.

export interface PendingRow {
  month: string;
  hasBilling: boolean;
  orders: number;
  totalCentavos: number;
}

export interface PendingInvoicing {
  /** Closed months whose global isn't out, oldest first. */
  globals: { month: string; orders: number; totalCentavos: number }[];
  /**
   * Delivered orders with billing data and no invoice of their own, and
   * the oldest month they're in (where "Ver pedidos" goes).
   */
  own: { orders: number; totalCentavos: number; oldestMonth: string | null };
}

export function summarizePending(
  rows: PendingRow[],
  opts: { globalFrom: string; currentMonth: string },
): PendingInvoicing {
  const globals = opts.globalFrom
    ? rows
        .filter(
          (r) =>
            !r.hasBilling &&
            r.month >= opts.globalFrom &&
            r.month < opts.currentMonth,
        )
        .map(({ month, orders, totalCentavos }) => ({
          month,
          orders,
          totalCentavos,
        }))
    : [];
  const withBilling = rows.filter((r) => r.hasBilling);
  const own = {
    orders: withBilling.reduce((n, r) => n + r.orders, 0),
    totalCentavos: withBilling.reduce((n, r) => n + r.totalCentavos, 0),
    oldestMonth: withBilling.map((r) => r.month).sort()[0] ?? null,
  };
  return { globals, own };
}

export function hasPending(p: PendingInvoicing): boolean {
  return p.globals.length > 0 || p.own.orders > 0;
}
