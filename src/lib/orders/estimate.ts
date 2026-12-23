// When a customer can expect their order, for the order page: ready 3
// business days after payment (Monterrey; weekends and federal holidays
// skipped), and with shipping, delivered the carrier's estimated days
// later. Shown only until it happens. Pure.
import { isBusinessDay, mtyToday } from "@/lib/shipping/label";

/** Production time promised in the emails ("3 días hábiles"). */
export const PRODUCTION_BUSINESS_DAYS = 3;
/** When the shipping quote has no estimate ("~2 más con envío"). */
export const FALLBACK_SHIPPING_DAYS = 2;

const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** `n` business days after `date` (YYYY-MM-DD), the day itself excluded. */
export function addBusinessDays(date: string, n: number): string {
  let day = date;
  for (let left = n; left > 0;) {
    day = addDays(day, 1);
    if (isBusinessDay(day)) left--;
  }
  return day;
}

export interface OrderEstimate {
  /** YYYY-MM-DD: ready for pickup, or handed to the carrier. */
  ready: string;
  /** YYYY-MM-DD: at the customer's door (shipping only). */
  arrives: string | null;
  /**
   * The ready date has passed and it isn't ready yet: the page says it's
   * taking longer instead of showing a date in the past.
   */
  late: boolean;
}

/**
 * The expected dates for a paid order; null once there's nothing left to
 * estimate (ready for pickup, shipped, delivered or refunded).
 */
export function estimateOrder(
  order: {
    paidAt: Date;
    stage: string;
    fulfillment: "pickup" | "shipping";
    /** The carrier's calendar days, from the shipping quote. */
    shippingDays: number | null;
  },
  now: Date = new Date(),
): OrderEstimate | null {
  if (order.stage !== "new" && order.stage !== "in_production") return null;
  const ready = addBusinessDays(
    mtyToday(order.paidAt),
    PRODUCTION_BUSINESS_DAYS,
  );
  // Ready "by the end of" its day: late from the next day on.
  const late = mtyToday(now) > ready;
  if (order.fulfillment === "pickup") return { ready, arrives: null, late };
  let arrives =
    order.shippingDays !== null
      ? addDays(ready, Math.max(1, order.shippingDays))
      : addBusinessDays(ready, FALLBACK_SHIPPING_DAYS);
  // The carrier counts calendar days, but doesn't deliver on a weekend or
  // holiday: the next business day.
  while (!isBusinessDay(arrives)) arrives = addDays(arrives, 1);
  return { ready, arrives, late };
}

/** "viernes 27 de diciembre". */
export function estimateDayText(date: string): string {
  return new Intl.DateTimeFormat("es-MX", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  })
    .format(new Date(`${date}T12:00:00Z`))
    .replace(",", "");
}
