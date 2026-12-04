// Pure cart list operations, shared by the guest cart (browser) and the
// account cart (server actions).
import { describeItem, isSameLine, priceItem } from "./kinds";
import {
  MAX_LINES,
  MAX_QUANTITY,
  type CartItem,
  type LineDescription,
  type NewCartItem,
  type PriceContext,
} from "./types";

/** Id and timestamp source, injected so tests are deterministic. */
export interface LineMaker {
  id(): string;
  now(): string;
}

export function clampQuantity(n: number): number {
  if (!Number.isFinite(n)) return 1;
  return Math.min(MAX_QUANTITY, Math.max(1, Math.round(n)));
}

export type AddResult =
  | { ok: true; items: CartItem[]; lineId: string }
  | { ok: false; error: "full" };

export function addLine(
  items: CartItem[],
  input: NewCartItem,
  make: LineMaker,
): AddResult {
  const match = items.find((item) => isSameLine(item, input));
  if (match) {
    return {
      ok: true,
      lineId: match.id,
      items: items.map((item) =>
        item === match
          ? { ...item, quantity: clampQuantity(item.quantity + input.quantity) }
          : item,
      ),
    };
  }
  if (items.length >= MAX_LINES) return { ok: false, error: "full" };
  const added: CartItem = {
    id: make.id(),
    kind: input.kind,
    config: input.config,
    quantity: clampQuantity(input.quantity),
    addedAt: make.now(),
  };
  return { ok: true, lineId: added.id, items: [...items, added] };
}

export function setLineQuantity(
  items: CartItem[],
  id: string,
  quantity: number,
): CartItem[] {
  return items.map((item) =>
    item.id === id ? { ...item, quantity: clampQuantity(quantity) } : item,
  );
}

/** Swaps a line's product (kind + config) in place; id, position, addedAt and quantity stay. */
export function replaceLine(
  items: CartItem[],
  id: string,
  input: NewCartItem,
): CartItem[] {
  return items.map((item) =>
    item.id === id ? { ...item, kind: input.kind, config: input.config } : item,
  );
}

/** A line can be replaced only by a product of the same kind. */
export function canReplaceLine(
  items: CartItem[],
  id: string,
  input: NewCartItem,
): boolean {
  return items.some((item) => item.id === id && item.kind === input.kind);
}

export function removeLine(items: CartItem[], id: string): CartItem[] {
  return items.filter((item) => item.id !== id);
}

/** Adds a guest cart into an account cart; lines past MAX_LINES are dropped. */
export function mergeLines(
  base: CartItem[],
  incoming: CartItem[],
  make: LineMaker,
): { items: CartItem[]; dropped: number } {
  let items = base;
  let dropped = 0;
  for (const { kind, config, quantity } of incoming) {
    const result = addLine(items, { kind, config, quantity }, make);
    if (result.ok) items = result.items;
    else dropped++;
  }
  return { items, dropped };
}

/** Row changes that turn `before` into `after` (matched by id). */
export function diffLines(before: CartItem[], after: CartItem[]) {
  const beforeById = new Map(before.map((item) => [item.id, item]));
  const afterIds = new Set(after.map((item) => item.id));
  return {
    inserts: after.filter((item) => !beforeById.has(item.id)),
    updates: after
      .filter((item) => {
        const old = beforeById.get(item.id);
        return (
          old !== undefined &&
          (old.quantity !== item.quantity ||
            old.kind !== item.kind ||
            JSON.stringify(old.config) !== JSON.stringify(item.config))
        );
      })
      .map(({ id, quantity, kind, config }) => ({
        id,
        quantity,
        kind,
        config,
      })),
    deletes: before
      .filter((item) => !afterIds.has(item.id))
      .map((item) => item.id),
  };
}

export function cartCount(items: CartItem[]): number {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

export interface PricedLine {
  item: CartItem;
  description: LineDescription;
  unitPrice: number | null;
  lineTotal: number | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function cartTotals(items: CartItem[], ctx: PriceContext) {
  const lines: PricedLine[] = items.map((item) => {
    const unitPrice = priceItem(item, ctx);
    return {
      item,
      description: describeItem(item),
      unitPrice,
      lineTotal: unitPrice === null ? null : round2(unitPrice * item.quantity),
    };
  });
  return {
    lines,
    subtotal: round2(lines.reduce((sum, l) => sum + (l.lineTotal ?? 0), 0)),
    /** Lines still for sale that wait for a price ("Precio por confirmar"). */
    unpricedCount: lines.filter(
      (l) => l.lineTotal === null && !l.description.unavailable,
    ).length,
    /** Lines whose product was removed; they can only be removed. */
    unavailableCount: lines.filter((l) => l.description.unavailable).length,
  };
}
