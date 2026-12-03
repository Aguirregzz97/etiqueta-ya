"use client";

import { useEffect, useRef } from "react";
import { useCart } from "@/components/cart/cart-provider";
import {
  parseStoredCart,
  readGuestCartRaw,
  writeGuestCart,
} from "@/lib/cart/storage";
import { paidCartLineIds, type PaidLine } from "@/lib/orders/match";

/**
 * Brings this browser's cart up to date after an order is placed. Guests: the
 * order's lines leave localStorage, only those still exactly as paid (a line
 * edited after checkout started stays). Signed in: the webhook already removed
 * them on the server, so the account cart is reloaded once.
 */
export function SyncCartAfterPayment({ lines }: { lines: PaidLine[] }) {
  const { status, mode, reload } = useCart();
  const done = useRef(false);
  const key = JSON.stringify(lines);
  useEffect(() => {
    if (done.current || status !== "ready") return;
    done.current = true;
    if (mode === "account") {
      void reload();
      return;
    }
    const paid = JSON.parse(key) as PaidLine[];
    if (paid.length === 0) return;
    const items = parseStoredCart(readGuestCartRaw());
    const ids = new Set(paidCartLineIds(paid, items));
    if (ids.size > 0) writeGuestCart(items.filter((item) => !ids.has(item.id)));
  }, [status, mode, reload, key]);
  return null;
}
