// Guest cart in localStorage. Writes notify same-tab subscribers directly
// (the `storage` event only reaches other tabs). If localStorage is
// unavailable (private mode, blocked site data) the cart lives in memory for
// this page session.
import { parseItems } from "./kinds";
import type { CartItem } from "./types";

export const GUEST_CART_KEY = "etiquetaya:cart:v1";

const listeners = new Set<() => void>();
let memory: string | null = null;
let useMemory = false;

function notify() {
  for (const listener of listeners) listener();
}

/** Valid items from a stored value; anything malformed reads as empty. */
export function parseStoredCart(raw: string | null): CartItem[] {
  if (!raw) return [];
  try {
    return parseItems(JSON.parse(raw));
  } catch {
    return [];
  }
}

/** The raw stored string (stable between calls, for useSyncExternalStore). */
export function readGuestCartRaw(): string | null {
  if (useMemory) return memory;
  try {
    return window.localStorage.getItem(GUEST_CART_KEY);
  } catch {
    useMemory = true;
    return memory;
  }
}

/** True when a localStorage write failed because the quota is used up. */
export function isQuotaExceeded(error: unknown): boolean {
  return (
    error instanceof DOMException &&
    (error.name === "QuotaExceededError" ||
      error.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
      error.code === 22 ||
      error.code === 1014)
  );
}

/**
 * Saves the guest cart. Returns false (and changes nothing) when the browser's
 * storage is full; any other failure falls back to memory and counts as saved.
 */
export function writeGuestCart(items: CartItem[]): boolean {
  const raw = JSON.stringify(items);
  try {
    if (useMemory) throw new Error("memory mode");
    window.localStorage.setItem(GUEST_CART_KEY, raw);
  } catch (error) {
    if (isQuotaExceeded(error)) return false;
    useMemory = true;
    memory = raw;
  }
  notify();
  return true;
}

export function clearGuestCart(): void {
  try {
    window.localStorage.removeItem(GUEST_CART_KEY);
  } catch {
    // Nothing stored there.
  }
  memory = null;
  notify();
}

export function subscribeGuestCart(onChange: () => void): () => void {
  listeners.add(onChange);
  const onStorage = (event: StorageEvent) => {
    if (event.key === GUEST_CART_KEY || event.key === null) onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}
