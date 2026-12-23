// The sales dashboard's "Clientes" and "Lo que piden" cards, from the
// period's paid orders. Pure.
import { LAMINATES, MATERIALS, SHAPES } from "@/lib/configurator/options";
import { findLaserFormat, formatInches } from "@/lib/laser/formats";
import type { SaleOrder } from "./aggregate";

/** Who placed an order, as far as the order knows. */
export interface Customer {
  /** Stable id of the order's customer fields (React keys, tests). */
  key: string;
  name: string | null;
  email: string | null;
  userId: string | null;
  guestId: string | null;
}

/** An email as compared: trimmed, any case; null when empty. */
export const normalEmail = (email: string | null | undefined) =>
  email?.trim().toLowerCase() || null;

/** The order's own customer key (account, else email, guest, order). */
export function customerKey(c: {
  email: string | null;
  userId: string | null;
  guestId: string | null;
  orderId: string;
}): string {
  if (c.userId) return `user:${c.userId}`;
  const email = normalEmail(c.email);
  if (email) return `email:${email}`;
  if (c.guestId) return `guest:${c.guestId}`;
  return `order:${c.orderId}`;
}

/**
 * Two orders by the same guest id are the same person only when their
 * emails don't disagree: the id is a browser cookie, shared by whoever
 * buys as a guest on that browser (an office computer).
 */
export const sameGuest = (a: string | null, b: string | null) =>
  !a || !b || a === b;

export interface CustomerRow {
  key: string;
  /** Name, else email, else "Cliente sin nombre". */
  label: string;
  email: string | null;
  orders: number;
  salesCentavos: number;
  /** Bought before this period too. */
  returning: boolean;
}

/**
 * The period's orders grouped into people: orders that share an account
 * or an email are one person, and so are orders that share a guest id
 * when their emails don't disagree (`sameGuest`). The same rule as
 * "Regresaron" (`returningMatcher`), so both parts of the card agree.
 */
function groupPeople(orders: SaleOrder[]): SaleOrder[][] {
  const parent = orders.map((_, i) => i);
  const find = (i: number): number =>
    parent[i] === i ? i : (parent[i] = find(parent[i]));
  const union = (a: number, b: number) => {
    parent[find(a)] = find(b);
  };
  const byUser = new Map<string, number>();
  const byEmail = new Map<string, number>();
  const byGuest = new Map<string, number[]>();
  orders.forEach((o, i) => {
    const c = o.customer;
    if (!c) return;
    const email = normalEmail(c.email);
    if (c.userId) {
      const j = byUser.get(c.userId);
      if (j === undefined) byUser.set(c.userId, i);
      else union(i, j);
    }
    if (email) {
      const j = byEmail.get(email);
      if (j === undefined) byEmail.set(email, i);
      else union(i, j);
    }
    if (c.guestId) {
      const seen = byGuest.get(c.guestId) ?? [];
      for (const j of seen) {
        if (sameGuest(email, normalEmail(orders[j].customer?.email))) {
          union(i, j);
        }
      }
      seen.push(i);
      byGuest.set(c.guestId, seen);
    }
  });
  const groups = new Map<number, SaleOrder[]>();
  orders.forEach((o, i) => {
    const root = find(i);
    groups.set(root, [...(groups.get(root) ?? []), o]);
  });
  return [...groups.values()];
}

const NO_CUSTOMER = (id: string): Customer => ({
  key: `order:${id}`,
  name: null,
  email: null,
  userId: null,
  guestId: null,
});

/**
 * Customers in the period: how many people, how many came back (bought
 * before the period too: `isReturning`), the share of sales they brought,
 * and the top spenders.
 */
export function customers(
  orders: SaleOrder[],
  isReturning: (c: Customer) => boolean,
  top = 5,
) {
  const all: CustomerRow[] = groupPeople(orders).map((group) => {
    // Newest first: its name and email win, but any order's name beats
    // an email (an order placed without one doesn't hide it).
    const people = group
      .sort((a, b) => b.paidAt.getTime() - a.paidAt.getTime())
      .map((o) => o.customer ?? NO_CUSTOMER(o.id));
    const name = people.find((c) => c.name?.trim())?.name?.trim() ?? null;
    const email = people.find((c) => normalEmail(c.email))?.email ?? null;
    return {
      key: people[people.length - 1].key,
      label: name || email || "Cliente sin nombre",
      email,
      orders: group.length,
      salesCentavos: group.reduce((s, o) => s + o.totalCentavos, 0),
      returning: people.some(isReturning),
    };
  });
  const returning = all.filter((r) => r.returning);
  // Several orders in this one period also makes a repeat customer.
  const repeatInPeriod = all.filter((r) => !r.returning && r.orders > 1);
  const salesCentavos = all.reduce((s, r) => s + r.salesCentavos, 0);
  const returningSalesCentavos = returning.reduce(
    (s, r) => s + r.salesCentavos,
    0,
  );
  return {
    total: all.length,
    returning: returning.length,
    new: all.length - returning.length,
    repeatInPeriod: repeatInPeriod.length,
    salesCentavos,
    returningSalesCentavos,
    top: all.sort((a, b) => b.salesCentavos - a.salesCentavos).slice(0, top),
  };
}

export interface ChoiceRow {
  label: string;
  /** Orders with at least one line that chose it. */
  orders: number;
  /** Labels with it. */
  labels: number;
}

/** Counts, largest first by labels. */
function ranked(rows: Map<string, Tally>, top?: number): ChoiceRow[] {
  const sorted = [...rows.values()]
    .map(({ orderIds, ...r }) => ({ ...r, orders: orderIds.size }))
    .sort((a, b) => b.labels - a.labels || b.orders - a.orders);
  return top === undefined ? sorted : sorted.slice(0, top);
}

interface Tally {
  label: string;
  orderIds: Set<string>;
  labels: number;
}

function count(
  rows: Map<string, Tally>,
  label: string,
  labels: number,
  orderId: string,
) {
  const row = rows.get(label) ?? { label, orderIds: new Set(), labels: 0 };
  row.orderIds.add(orderId);
  row.labels += labels;
  rows.set(label, row);
}

const nameOf = (list: readonly { id: string; label: string }[], id: unknown) =>
  list.find((c) => c.id === id)?.label ?? null;

/**
 * The labels a laser line printed: whole sheets, at least the minimum it
 * was ordered with (`print_spec`; lines from before it: whole sheets only).
 */
export function laserLabelsPrinted(
  requested: number,
  perSheet: number,
  printSpec: unknown,
): number {
  const min =
    printSpec &&
    typeof printSpec === "object" &&
    typeof (printSpec as { minSheets?: unknown }).minSheets === "number"
      ? (printSpec as { minSheets: number }).minSheets
      : 0;
  if (requested <= 0) return 0;
  return Math.max(min, Math.ceil(requested / perSheet)) * perSheet;
}

/**
 * What custom-label lines chose: digital material, finish, shape and the
 * most-ordered sizes; laser formats and black and white vs color. Weighted
 * by labels (laser: printed, `laserLabelsPrinted`); `orders` counts
 * distinct orders.
 */
export function choices(orders: SaleOrder[], topSizes = 5) {
  const material = new Map<string, Tally>();
  const laminate = new Map<string, Tally>();
  const shape = new Map<string, Tally>();
  const size = new Map<string, Tally>();
  const format = new Map<string, Tally>();
  const print = new Map<string, Tally>();
  for (const o of orders) {
    for (const l of o.lines) {
      const c = (l.config ?? {}) as Record<string, unknown>;
      const requested = typeof c.labels === "number" ? c.labels : 0;
      if (l.kind === "digital-label") {
        const labels = requested * l.quantity;
        const m = nameOf(MATERIALS, c.material);
        if (m) count(material, m, labels, o.id);
        const lam = nameOf(LAMINATES, c.laminate);
        if (lam) count(laminate, lam, labels, o.id);
        const s = nameOf(SHAPES, c.shape);
        if (s) count(shape, s, labels, o.id);
        if (typeof c.widthIn === "number" && typeof c.heightIn === "number") {
          const text =
            c.shape === "circle"
              ? `Ø ${formatInches(c.widthIn)} in`
              : `${formatInches(c.widthIn)} × ${formatInches(c.heightIn)} in`;
          count(size, text, labels, o.id);
        }
      } else if (l.kind === "laser-label") {
        const f = findLaserFormat(String(c.formatId));
        if (!f) continue;
        const labels =
          laserLabelsPrinted(requested, f.perSheet, l.printSpec) * l.quantity;
        count(format, `${f.perSheet} por hoja`, labels, o.id);
        if (c.print === "bw" || c.print === "color") {
          count(
            print,
            c.print === "bw" ? "Blanco y negro" : "A color",
            labels,
            o.id,
          );
        }
      }
    }
  }
  return {
    digital: {
      material: ranked(material),
      laminate: ranked(laminate),
      shape: ranked(shape),
      sizes: ranked(size, topSizes),
    },
    laser: {
      formats: ranked(format),
      print: ranked(print),
    },
  };
}
