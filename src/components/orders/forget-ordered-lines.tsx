"use client";

import { useEffect } from "react";
import {
  parseStoredCart,
  readGuestCartRaw,
  writeGuestCart,
} from "@/lib/cart/storage";

/** Removes a guest order's lines from this browser's cart. */
export function ForgetOrderedLines({ lineIds }: { lineIds: string[] }) {
  const key = lineIds.join(",");
  useEffect(() => {
    if (!key) return;
    const ids = new Set(key.split(","));
    const items = parseStoredCart(readGuestCartRaw());
    const left = items.filter((item) => !ids.has(item.id));
    if (left.length !== items.length) writeGuestCart(left);
  }, [key]);
  return null;
}
