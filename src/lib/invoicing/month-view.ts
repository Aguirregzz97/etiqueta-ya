// What /admin/facturacion shows: each delivered order's invoice state (its
// row badge and category), each month's mark in the month strip, and the
// factura global card's state. Pure.
import type { InvoiceRow, MonthOrder } from "./server";

export type Category = "own" | "global" | "todo" | "problem";
import type { Tone } from "@/lib/tone";
export type { Tone };

/** A stamp that got no answer this long is stuck (Facturapi gives up at 30 s). */
export const STUCK_MS = 60_000;
/** Orders with billing data are stamped right after delivery; later is late. */
export const STAMP_GRACE_MS = 2 * 60_000;

export interface RowState {
  category: Category;
  text: string;
  tone: Tone;
  /** Its own valid invoice, downloadable. */
  invoiceId: string | null;
  /** Fixed from the order page's Factura card. */
  resolve: boolean;
  /** Waits for a global the panel issues (not out yet). */
  awaitsGlobal: boolean;
}

export interface MonthContext {
  /** The month's live global (valid or stamping), if any. */
  liveGlobal: boolean;
  /** Ajustes → Facturación → "El panel la emite desde" ("" = off). */
  globalFrom: string;
  now: Date;
}

/** The global is the accountant's that month (before the panel took over). */
export const accountantsMonth = (month: string, globalFrom: string) =>
  !globalFrom || month < globalFrom;

type OrderFacts = Pick<
  MonthOrder,
  | "month"
  | "deliveredAt"
  | "hasBilling"
  | "own"
  | "failed"
  | "globalId"
  | "globalFolio"
>;

export function invoiceStateOf(o: OrderFacts, ctx: MonthContext): RowState {
  const base = { invoiceId: null, resolve: false, awaitsGlobal: false };
  const now = ctx.now.getTime();
  if (o.own?.status === "valid")
    return {
      ...base,
      category: "own",
      text: o.own.folio ? `Factura propia ${o.own.folio}` : "Factura propia",
      tone: "ok",
      invoiceId: o.own.id,
    };
  if (o.own)
    return now - o.own.createdAt.getTime() > STUCK_MS
      ? {
          ...base,
          category: "problem",
          text: "Facturapi no respondió",
          tone: "error",
          resolve: true,
        }
      : { ...base, category: "own", text: "Timbrando…", tone: "neutral" };
  if (o.globalId)
    return {
      ...base,
      category: "global",
      text: o.globalFolio ? `En la global ${o.globalFolio}` : "En la global",
      tone: "ok",
    };
  // A refused stamp matters while it still has billing data; once staff
  // send it to the global ("Mandar a la global" clears it), it waits there.
  if (o.failed && o.hasBilling)
    return {
      ...base,
      category: "problem",
      text: `No se timbró: ${o.failed}`,
      tone: "error",
      resolve: true,
    };
  if (o.hasBilling)
    return now - o.deliveredAt.getTime() < STAMP_GRACE_MS
      ? {
          ...base,
          category: "todo",
          text: "Se factura en un momento",
          tone: "neutral",
        }
      : {
          ...base,
          category: "todo",
          text: "Por facturar",
          tone: "warn",
          resolve: true,
        };
  if (accountantsMonth(o.month, ctx.globalFrom))
    return {
      ...base,
      category: "global",
      text: "Global del contador",
      tone: "neutral",
    };
  if (ctx.liveGlobal)
    return {
      ...base,
      category: "problem",
      text: "Quedó fuera de la global",
      tone: "error",
      resolve: true,
    };
  return {
    ...base,
    category: "global",
    text: "Va en la global",
    tone: "neutral",
    awaitsGlobal: true,
  };
}

export type MonthMark =
  "current" | "attention" | "done" | "accountant" | "empty";

/** The month's mark in the strip. */
export function monthMark(
  month: string,
  states: RowState[],
  opts: {
    currentMonth: string;
    global: GlobalState["kind"];
    globalFrom: string;
  },
): MonthMark {
  const current = month === opts.currentMonth;
  const work = states.some(
    (s) => s.category === "problem" || (s.category === "todo" && s.resolve),
  );
  // Also with no orders left (all refunded or moved back after it).
  const globalWork =
    opts.global === "due" ||
    opts.global === "failed" ||
    opts.global === "stuck";
  if (work || globalWork) return "attention";
  if (states.length === 0) return current ? "current" : "empty";
  if (current) return "current";
  // The accountant issues that month's global (none from the panel).
  if (
    opts.global === "accountant" &&
    states.some((s) => s.category === "global")
  )
    return "accountant";
  return "done";
}

export interface CategoryTotals {
  orders: number;
  totalCentavos: number;
}

export function totalsByCategory(
  rows: { state: RowState; totalCentavos: number }[],
): Record<Category, CategoryTotals> {
  const out: Record<Category, CategoryTotals> = {
    own: { orders: 0, totalCentavos: 0 },
    global: { orders: 0, totalCentavos: 0 },
    todo: { orders: 0, totalCentavos: 0 },
    problem: { orders: 0, totalCentavos: 0 },
  };
  for (const r of rows) {
    out[r.state.category].orders += 1;
    out[r.state.category].totalCentavos += r.totalCentavos;
  }
  return out;
}

export type GlobalState =
  | { kind: "issued"; invoice: InvoiceRow }
  | { kind: "stamping" }
  | { kind: "stuck"; invoiceId: string }
  | { kind: "failed"; error: string | null }
  | { kind: "due" }
  | { kind: "open" }
  | { kind: "accountant" }
  | { kind: "empty" };

/** The factura global card for one month. */
export function globalStateOf(
  month: string,
  globals: InvoiceRow[],
  opts: {
    currentMonth: string;
    globalFrom: string;
    /** Orders waiting for this month's global. */
    awaiting: number;
    now: Date;
  },
): GlobalState {
  const live = globals.find(
    (g) =>
      g.month === month && (g.status === "valid" || g.status === "creating"),
  );
  if (live?.status === "valid") return { kind: "issued", invoice: live };
  if (live)
    return opts.now.getTime() - live.createdAt.getTime() > STUCK_MS
      ? { kind: "stuck", invoiceId: live.id }
      : { kind: "stamping" };
  if (accountantsMonth(month, opts.globalFrom)) return { kind: "accountant" };
  if (month >= opts.currentMonth) return { kind: "open" };
  if (opts.awaiting === 0) return { kind: "empty" };
  const failed = globals.find(
    (g) => g.month === month && g.status === "failed",
  );
  return failed ? { kind: "failed", error: failed.error } : { kind: "due" };
}
