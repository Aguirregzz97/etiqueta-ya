// The guest cart the browser sends (checkout, shipping quotes). Pure.
import { parseItem } from "@/lib/cart/kinds";
import { MAX_LINES, type CartItem } from "@/lib/cart/types";
import type { LineProblem } from "./build";

/** Guest items from the browser; invalid ones become problems, not silent drops. */
export function parseGuestItems(raw: unknown): {
  items: CartItem[];
  problems: LineProblem[];
} {
  const items: CartItem[] = [];
  const problems: LineProblem[] = [];
  if (!Array.isArray(raw)) return { items, problems };
  for (const entry of raw.slice(0, MAX_LINES)) {
    const item = parseItem(entry);
    if (item) items.push(item);
    else {
      const id = (entry as { id?: unknown } | null)?.id;
      if (typeof id === "string") {
        problems.push({ lineId: id, reason: "unavailable" });
      }
    }
  }
  return { items, problems };
}
