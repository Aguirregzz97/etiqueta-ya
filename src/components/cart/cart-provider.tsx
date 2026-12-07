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
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useSession } from "@/lib/auth/client";
import {
  addCartItem,
  getCart,
  mergeGuestCart,
  removeCartItem,
  replaceCartItem,
  setCartItemQuantity,
  type CartActionResult,
  type CartError,
} from "@/lib/cart/actions";
import {
  addLine,
  canReplaceLine,
  cartCount,
  removeLine,
  replaceLine,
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
import { parseNewItem } from "@/lib/cart/kinds";
import { startCheckout } from "@/lib/orders/actions";
import type { Delivery } from "@/lib/shipping/delivery";
import type { LineProblem } from "@/lib/orders/build";
import { MAX_LINES, type CartItem, type NewCartItem } from "@/lib/cart/types";

const DROPPED_NOTICE =
  "Algunos diseños de tu carrito no se pudieron pasar a tu cuenta.";

export type CartOpResult = { ok: true } | { ok: false; message: string };

export type CheckoutOpResult =
  | { ok: true; url: string }
  | { ok: false; message: string; problems?: LineProblem[] };

const CHECKOUT_MESSAGES = {
  empty: "No hay productos con precio para pagar.",
  problems: "Algunos productos de tu carrito necesitan revisión.",
  "too-large":
    "Tu pedido pasa del máximo que podemos cobrar en línea. Escríbenos y lo armamos contigo.",
  "postal-code":
    "Escribe un código postal de 5 dígitos para calcular el envío.",
  server: "No pudimos iniciar el pago. Intenta de nuevo.",
} as const;

interface CartContextValue {
  items: CartItem[];
  /** Sum of quantities. */
  count: number;
  status: "loading" | "ready";
  /** Where the cart lives: localStorage (guest) or the account. */
  mode: "loading" | "guest" | "account";
  /** Set when the account cart couldn't be loaded. */
  loadError: string | null;
  add(input: NewCartItem): Promise<CartOpResult>;
  setQuantity(id: string, quantity: number): Promise<CartOpResult>;
  remove(id: string): Promise<CartOpResult>;
  replace(lineId: string, input: NewCartItem): Promise<CartOpResult>;
  checkout(delivery: Delivery): Promise<CheckoutOpResult>;
  /** Re-reads the account cart from the server; no-op for guests. */
  reload(): Promise<void>;
}

export const CART_MESSAGES: Record<
  CartError | "loading" | "storageFull",
  string
> = {
  full: `Tu carrito ya tiene ${MAX_LINES} productos. Quita alguno para agregar más.`,
  invalid: "No pudimos agregar este producto.",
  unauthorized: "Tu sesión terminó. Vuelve a iniciar sesión.",
  server: "No pudimos actualizar tu carrito. Intenta de nuevo.",
  storageFull:
    "Tu carrito ocupa demasiado espacio en este navegador. Inicia sesión para guardarlo en tu cuenta o quita algún producto.",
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
  // Latest account state, readable synchronously from event handlers.
  const accountRef = useRef<AccountCart | null>(null);
  // Every signed-in server call runs through this queue, one at a time.
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());
  // Queued operations (add/set/remove) that haven't finished yet.
  const pendingRef = useRef(0);
  // Last items the server confirmed; what a failed change rolls back to.
  const confirmedRef = useRef<CartItem[]>([]);

  const commitAccount = useCallback((next: AccountCart) => {
    accountRef.current = next;
    setAccount(next);
  }, []);

  const enqueue = useCallback(<T,>(job: () => Promise<T>): Promise<T> => {
    const run = queueRef.current.then(job, job);
    queueRef.current = run.catch(() => {});
    return run;
  }, []);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void enqueue(async () => {
      // Read inside the job: a repeated effect run (StrictMode) finds the guest
      // cart already cleared and only loads the account cart.
      const local = parseStoredCart(readGuestCartRaw());
      // Clear before merging so a second tab (or a lost response after the
      // server committed) can't merge the same items twice.
      if (local.length > 0) clearGuestCart();
      const result = await call(() =>
        local.length > 0 ? mergeGuestCart(local) : getCart(),
      );
      // Definite failure: put the guest cart back (unless one was written
      // meanwhile) so the merge retries on the next load.
      if (!result.ok && local.length > 0 && readGuestCartRaw() === null) {
        writeGuestCart(local);
      }
      if (cancelled) return;
      confirmedRef.current = result.ok ? result.items : [];
      commitAccount(
        result.ok
          ? {
              userId,
              items: result.items,
              loadError: result.dropped ? DROPPED_NOTICE : null,
            }
          : { userId, items: [], loadError: CART_MESSAGES[result.error] },
      );
    });
    return () => {
      cancelled = true;
    };
  }, [userId, enqueue, commitAccount]);

  // Better Auth sets isPending again on every refetch (tab refocus) while a
  // guest's data is null, so latch the first resolution instead of following
  // isPending. State set during render (guarded) is the pattern React lint
  // accepts here; a ref can't be read during render.
  const [sessionKnown, setSessionKnown] = useState(false);
  if (!isPending && !sessionKnown) setSessionKnown(true);
  const mode: "loading" | "guest" | "account" = userId
    ? "account"
    : sessionKnown || !isPending
      ? "guest"
      : "loading";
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

  /** Optimistic update on the current state, then a queued server call. */
  const runAccount = useCallback(
    (
      transform: (items: CartItem[]) => CartItem[],
      action: () => Promise<CartActionResult>,
    ): Promise<CartOpResult> => {
      const current = accountRef.current;
      if (!userId || !current || current.userId !== userId)
        return Promise.resolve({ ok: false, message: CART_MESSAGES.loading });
      commitAccount({
        userId,
        items: transform(current.items),
        loadError: null,
      });
      pendingRef.current++;
      return enqueue(async (): Promise<CartOpResult> => {
        const result = await call(action);
        // On failure, reconcile with the server instead of restoring a snapshot.
        const settled = result.ok ? result : await call(getCart);
        pendingRef.current--;
        if (settled.ok) confirmedRef.current = settled.items;
        const latest = accountRef.current;
        if (
          !settled.ok &&
          pendingRef.current === 0 &&
          latest?.userId === userId
        ) {
          // Neither the change nor a refresh worked: roll back.
          commitAccount({ ...latest, items: confirmedRef.current });
        }
        if (
          settled.ok &&
          pendingRef.current === 0 &&
          latest?.userId === userId
        ) {
          commitAccount({ ...latest, items: settled.items });
        }
        return result.ok
          ? { ok: true }
          : { ok: false, message: CART_MESSAGES[result.error] };
      });
    },
    [userId, enqueue, commitAccount],
  );

  const add = useCallback(
    async (input: NewCartItem): Promise<CartOpResult> => {
      if (!ready) return { ok: false, message: CART_MESSAGES.loading };
      if (mode === "guest") {
        const item = parseNewItem(input);
        if (!item) return { ok: false, message: CART_MESSAGES.invalid };
        const result = addLine(parseStoredCart(readGuestCartRaw()), item, make);
        if (!result.ok)
          return { ok: false, message: CART_MESSAGES[result.error] };
        if (!writeGuestCart(result.items))
          return { ok: false, message: CART_MESSAGES.storageFull };
        return { ok: true };
      }
      const check = addLine(accountRef.current?.items ?? [], input, make);
      if (!check.ok) return { ok: false, message: CART_MESSAGES[check.error] };
      const current = accountRef.current?.items ?? [];
      // Only a newly created line gets its client id sent to the server.
      const newLineId = current.some((item) => item.id === check.lineId)
        ? undefined
        : check.lineId;
      return runAccount(
        (items) => {
          const r = addLine(items, input, {
            ...make,
            id: () => newLineId ?? make.id(),
          });
          return r.ok ? r.items : items;
        },
        () => addCartItem(input, newLineId),
      );
    },
    [ready, mode, runAccount],
  );

  const setQuantity = useCallback(
    async (id: string, quantity: number): Promise<CartOpResult> => {
      if (!ready) return { ok: false, message: CART_MESSAGES.loading };
      if (mode === "guest") {
        const saved = writeGuestCart(
          setLineQuantity(parseStoredCart(readGuestCartRaw()), id, quantity),
        );
        return saved
          ? { ok: true }
          : { ok: false, message: CART_MESSAGES.storageFull };
      }
      return runAccount(
        (items) => setLineQuantity(items, id, quantity),
        () => setCartItemQuantity(id, quantity),
      );
    },
    [ready, mode, runAccount],
  );

  const remove = useCallback(
    async (id: string): Promise<CartOpResult> => {
      if (!ready) return { ok: false, message: CART_MESSAGES.loading };
      if (mode === "guest") {
        const saved = writeGuestCart(
          removeLine(parseStoredCart(readGuestCartRaw()), id),
        );
        return saved
          ? { ok: true }
          : { ok: false, message: CART_MESSAGES.storageFull };
      }
      return runAccount(
        (items) => removeLine(items, id),
        () => removeCartItem(id),
      );
    },
    [ready, mode, runAccount],
  );

  const replace = useCallback(
    async (lineId: string, input: NewCartItem): Promise<CartOpResult> => {
      if (!ready) return { ok: false, message: CART_MESSAGES.loading };
      if (mode === "guest") {
        const item = parseNewItem(input);
        if (!item) return { ok: false, message: CART_MESSAGES.invalid };
        const current = parseStoredCart(readGuestCartRaw());
        if (!canReplaceLine(current, lineId, item))
          return { ok: false, message: CART_MESSAGES.invalid };
        return writeGuestCart(replaceLine(current, lineId, item))
          ? { ok: true }
          : { ok: false, message: CART_MESSAGES.storageFull };
      }
      if (!canReplaceLine(accountRef.current?.items ?? [], lineId, input))
        return { ok: false, message: CART_MESSAGES.invalid };
      return runAccount(
        (items) => replaceLine(items, lineId, input),
        () => replaceCartItem(lineId, input),
      );
    },
    [ready, mode, runAccount],
  );

  const checkout = useCallback(
    async (delivery: Delivery): Promise<CheckoutOpResult> => {
      if (!ready) return { ok: false, message: CART_MESSAGES.loading };
      const run = async (): Promise<CheckoutOpResult> => {
        try {
          const result = await startCheckout(
            mode === "guest" ? parseStoredCart(readGuestCartRaw()) : null,
            delivery,
          );
          return result.ok
            ? result
            : {
                ok: false,
                message: CHECKOUT_MESSAGES[result.error],
                problems: result.problems,
              };
        } catch {
          return { ok: false, message: CHECKOUT_MESSAGES.server };
        }
      };
      // Signed in: the server reads the saved cart, so wait for queued changes.
      return mode === "guest" ? run() : enqueue(run);
    },
    [ready, mode, enqueue],
  );

  const reload = useCallback(async (): Promise<void> => {
    if (mode !== "account" || !userId) return;
    await enqueue(async () => {
      const result = await call(getCart);
      if (!result.ok) return;
      confirmedRef.current = result.items;
      const latest = accountRef.current;
      // Like a settled change: don't overwrite optimistic state still queued.
      if (pendingRef.current === 0 && latest?.userId === userId) {
        commitAccount({ ...latest, items: result.items });
      }
    });
  }, [mode, userId, enqueue, commitAccount]);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      count: cartCount(items),
      status: ready ? "ready" : "loading",
      mode,
      loadError: mode === "account" ? (accountCart?.loadError ?? null) : null,
      add,
      setQuantity,
      remove,
      replace,
      checkout,
      reload,
    }),
    [
      items,
      ready,
      mode,
      accountCart,
      add,
      setQuantity,
      remove,
      replace,
      checkout,
      reload,
    ],
  );

  return <CartContext value={value}>{children}</CartContext>;
}
