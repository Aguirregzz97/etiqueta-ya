// Invoicing months, in Monterrey time: an order belongs to the month it
// was delivered; the factura global covers one closed month. Pure.

/** "2026-12" for a moment, in Monterrey. */
export function mtyMonth(at: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Monterrey",
    year: "numeric",
    month: "2-digit",
  })
    .format(at)
    .slice(0, 7);
}

export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

/** The month before "2026-01" is "2025-12". */
export function previousMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

export function nextMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

/** True once the month is over in Monterrey (its global can be issued). */
export function monthClosed(month: string, now: Date): boolean {
  return month < mtyMonth(now);
}

/** "noviembre de 2026". */
export function monthText(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("es-MX", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, 15)));
}

/**
 * The month's bounds as UTC instants: from its first midnight in Monterrey
 * to the next month's. Monterrey has no daylight saving (UTC−6).
 */
export function monthRange(month: string): { from: Date; to: Date } {
  const start = (mm: string) => new Date(`${mm}-01T06:00:00Z`);
  return { from: start(month), to: start(nextMonth(month)) };
}

/** The SAT's month code for a global invoice ("01" … "12"). */
export function satMonth(month: string): string {
  return month.slice(5, 7);
}

/** "Dic", for the month picker. */
export function monthAbbr(month: string): string {
  const [y, m] = month.split("-").map(Number);
  const name = new Intl.DateTimeFormat("es-MX", {
    month: "short",
    timeZone: "UTC",
  })
    .format(new Date(Date.UTC(y, m - 1, 15)))
    .replace(".", "");
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** "2026-01" … "2026-12". */
export function monthsOfYear(year: number): string[] {
  return Array.from(
    { length: 12 },
    (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`,
  );
}

/**
 * Whether a customer can still ask for their own invoice: until the month
 * the order was delivered in closes (Monterrey), when its sales go in the
 * factura global; always before delivery (`deliveredAt` null).
 */
export function invoiceRequestOpen(
  deliveredAt: Date | null,
  now: Date,
): boolean {
  return !deliveredAt || mtyMonth(deliveredAt) >= mtyMonth(now);
}
