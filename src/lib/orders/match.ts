// Which cart lines are the ones an order paid for. A line edited after
// checkout started (quantity, options, a same-config add merged into it) is
// not the paid line anymore and must stay in the cart.
// Pure: no server-only imports (used by the order page in the browser too).

/** An order line as it was frozen at checkout. */
export interface PaidLine {
  cartLineId: string;
  kind: string;
  config: unknown;
  quantity: number;
  /** Digital labels: the planilla settings it was priced with. */
  printSpec?: unknown;
}

interface CartLineLike {
  id: string;
  kind: string;
  config: unknown;
  quantity: number;
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, sortKeys((value as Record<string, unknown>)[key])]),
    );
  }
  return value;
}

/** JSON with object keys sorted at every depth (jsonb may reorder keys). */
export function stableStringify(value: unknown): string {
  return JSON.stringify(sortKeys(value)) ?? "";
}

export function matchesPaidLine(paid: PaidLine, item: CartLineLike): boolean {
  return (
    paid.cartLineId === item.id &&
    paid.kind === item.kind &&
    paid.quantity === item.quantity &&
    stableStringify(paid.config) === stableStringify(item.config)
  );
}

/** Ids of `items` that are still exactly a line the order paid for. */
export function paidCartLineIds(
  paid: PaidLine[],
  items: CartLineLike[],
): string[] {
  return items
    .filter((item) => paid.some((line) => matchesPaidLine(line, item)))
    .map((item) => item.id);
}
