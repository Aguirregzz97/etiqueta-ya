"use client";

import { useEffect } from "react";
import {
  parseStoredCart,
  readGuestCartRaw,
  writeGuestCart,
} from "@/lib/cart/storage";
import { paidCartLineIds, type PaidLine } from "@/lib/orders/match";

/**
 * Removes a guest order's lines from this browser's cart, only those still
 * exactly as paid (a line edited after checkout started stays).
 */
export function ForgetOrderedLines({ lines }: { lines: PaidLine[] }) {
  const key = JSON.stringify(lines);
  useEffect(() => {
    const paid = JSON.parse(key) as PaidLine[];
    if (paid.length === 0) return;
    const items = parseStoredCart(readGuestCartRaw());
    const ids = new Set(paidCartLineIds(paid, items));
    if (ids.size > 0) writeGuestCart(items.filter((item) => !ids.has(item.id)));
  }, [key]);
  return null;
}
