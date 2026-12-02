"use client";

// One cart for the whole site. Guests: localStorage (src/lib/cart/storage).
// Signed in: server actions (src/lib/cart/actions), with optimistic updates
// rolled back on failure. When a session appears and the browser still holds
// a guest cart, it is merged into the account and then cleared; if the merge
// fails the guest cart is kept and retried on the next load.
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { useSession } from "@/lib/auth/client";
import {
  addCartItem,
  getCart,
  mergeGuestCart,
  removeCartItem,
  setCartItemQuantity,
  type CartActionResult,
  type CartError,
} from "@/lib/cart/actions";
import {
  addLine,
  cartCount,
  removeLine,
  setLineQuantity,
  type LineMaker,
} from "@/lib/cart/ops";
import {
  clearGuestCart,
  parseStoredCart,
  readGuestCartRaw,
  subscribeGuestCart,
  writeGuestCart,
} from "@/lib/cart/storage";
import { MAX_LINES, type CartItem, type NewCartItem } from "@/lib/cart/types";

export type CartOpResult = { ok: true } | { ok: false; message: string };

interface CartContextValue {
  items: CartItem[];
  /** Sum of quantities. */
  count: number;
  status: "loading" | "ready";
  /** Set when the account cart couldn't be loaded. */
  loadError: string | null;
  add(input: NewCartItem): Promise<CartOpResult>;
  setQuantity(id: string, quantity: number): Promise<CartOpResult>;
  remove(id: string): Promise<CartOpResult>;
}

const MESSAGES: Record<CartError | "loading", string> = {
  full: `Tu carrito ya tiene ${MAX_LINES} productos. Quita alguno para agregar más.`,
  invalid: "No pudimos agregar este producto.",
  unauthorized: "Tu sesión terminó. Vuelve a iniciar sesión.",
  server: "No pudimos actualizar tu carrito. Intenta de nuevo.",
  loading: "Estamos cargando tu carrito. Intenta de nuevo en un momento.",
};

const make: LineMaker = {
  id: () => crypto.randomUUID(),
  now: () => new Date().toISOString(),
};

/** Server actions throw on network failure; treat that as a server error. */
async function call(
  action: () => Promise<CartActionResult>,
): Promise<CartActionResult> {
  try {
    return await action();
  } catch {
    return { ok: false, error: "server" };
  }
}

const CartContext = createContext<CartContextValue | null>(null);

export function useCart(): CartContextValue {
  const value = use(CartContext);
  if (!value) throw new Error("useCart must be used inside <CartProvider>");
  return value;
}

const noopSubscribe = () => () => {};

interface AccountCart {
  userId: string;
  items: CartItem[];
  loadError: string | null;
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { data: session, isPending, error: sessionError } = useSession();
  // A session that can't be loaded counts as signed out (like the header).
  const userId = session && !sessionError ? session.user.id : null;

  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  const guestRaw = useSyncExternalStore(
    subscribeGuestCart,
    readGuestCartRaw,
    () => null,
  );
  const guestItems = useMemo(() => parseStoredCart(guestRaw), [guestRaw]);

  const [account, setAccount] = useState<AccountCart | null>(null);
  const accountCart = account && account.userId === userId ? account : null;

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void (async () => {
      const local = parseStoredCart(readGuestCartRaw());
      const result = await call(() =>
        local.length > 0 ? mergeGuestCart(local) : getCart(),
      );
      // Clear even if this effect was cancelled: the server already has them.
      if (result.ok && local.length > 0) clearGuestCart();
      if (cancelled) return;
      setAccount(
        result.ok
          ? { userId, items: result.items, loadError: null }
          : { userId, items: [], loadError: MESSAGES[result.error] },
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const mode: "loading" | "guest" | "account" = isPending
    ? "loading"
    : userId
      ? "account"
      : "guest";
  const ready =
    (mode === "guest" && hydrated) ||
    (mode === "account" && accountCart !== null);
  const items = useMemo(
    () =>
      mode === "guest"
        ? guestItems
        : mode === "account"
          ? (accountCart?.items ?? [])
          : [],
    [mode, guestItems, accountCart],
  );

  const runAccount = useCallback(
    async (
      optimistic: CartItem[],
      action: () => Promise<CartActionResult>,
    ): Promise<CartOpResult> => {
      if (!userId || !accountCart)
        return { ok: false, message: MESSAGES.loading };
      const before = accountCart.items;
      setAccount({ userId, items: optimistic, loadError: null });
      const result = await call(action);
      setAccount((current) =>
        current?.userId === userId
          ? { ...current, items: result.ok ? result.items : before }
          : current,
      );
      return result.ok
        ? { ok: true }
        : { ok: false, message: MESSAGES[result.error] };
    },
    [userId, accountCart],
  );

  const add = useCallback(
    async (input: NewCartItem): Promise<CartOpResult> => {
      if (!ready) return { ok: false, message: MESSAGES.loading };
      const current =
        mode === "guest"
          ? parseStoredCart(readGuestCartRaw())
          : (accountCart?.items ?? []);
      const result = addLine(current, input, make);
      if (!result.ok) return { ok: false, message: MESSAGES[result.error] };
      if (mode === "guest") {
        writeGuestCart(result.items);
        return { ok: true };
      }
      return runAccount(result.items, () => addCartItem(input));
    },
    [ready, mode, accountCart, runAccount],
  );

  const setQuantity = useCallback(
    async (id: string, quantity: number): Promise<CartOpResult> => {
      if (!ready) return { ok: false, message: MESSAGES.loading };
      if (mode === "guest") {
        writeGuestCart(
          setLineQuantity(parseStoredCart(readGuestCartRaw()), id, quantity),
        );
        return { ok: true };
      }
      return runAccount(
        setLineQuantity(accountCart?.items ?? [], id, quantity),
        () => setCartItemQuantity(id, quantity),
      );
    },
    [ready, mode, accountCart, runAccount],
  );

  const remove = useCallback(
    async (id: string): Promise<CartOpResult> => {
      if (!ready) return { ok: false, message: MESSAGES.loading };
      if (mode === "guest") {
        writeGuestCart(removeLine(parseStoredCart(readGuestCartRaw()), id));
        return { ok: true };
      }
      return runAccount(removeLine(accountCart?.items ?? [], id), () =>
        removeCartItem(id),
      );
    },
    [ready, mode, accountCart, runAccount],
  );

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      count: cartCount(items),
      status: ready ? "ready" : "loading",
      loadError: mode === "account" ? (accountCart?.loadError ?? null) : null,
      add,
      setQuantity,
      remove,
    }),
    [items, ready, mode, accountCart, add, setQuantity, remove],
  );

  return <CartContext value={value}>{children}</CartContext>;
}
