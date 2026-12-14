import { describe, expect, it } from "vitest";
import {
  globalStateOf,
  invoiceStateOf,
  monthMark,
  totalsByCategory,
  type MonthContext,
} from "./month-view";
import type { InvoiceRow, MonthOrder } from "./server";

const now = new Date("2026-12-14T18:00:00Z");
const ago = (ms: number) => new Date(now.getTime() - ms);
const order = (over: Partial<MonthOrder> = {}): MonthOrder => ({
  id: "o1",
  number: 1042,
  totalCentavos: 125_000,
  deliveredAt: ago(86_400_000),
  month: "2026-11",
  hasBilling: false,
  stripePaymentIntentId: null,
  own: null,
  failed: null,
  globalId: null,
  globalFolio: null,
  ...over,
});
const ctx = (over: Partial<MonthContext> = {}): MonthContext => ({
  liveGlobal: false,
  globalFrom: "2026-10",
  now,
  ...over,
});
const own = (status: "valid" | "creating", createdAt = ago(86_400_000)) => ({
  id: "inv1",
  status,
  uuid: "U",
  folio: "A-12",
  createdAt,
});
const global = (over: Partial<InvoiceRow> = {}): InvoiceRow => ({
  id: "g1",
  kind: "global",
  orderId: null,
  month: "2026-11",
  status: "valid",
  facturapiId: "f",
  uuid: "U",
  series: "G",
  folioNumber: 3,
  totalCentavos: 1000,
  error: null,
  cancellationStatus: null,
  emailedAt: null,
  emailError: null,
  createdAt: ago(86_400_000),
  canceledAt: null,
  ...over,
});

describe("invoiceStateOf", () => {
  it("own valid invoice: downloadable, with its folio", () => {
    const s = invoiceStateOf(order({ own: own("valid") }), ctx());
    expect(s).toMatchObject({
      category: "own",
      text: "Factura propia A-12",
      tone: "ok",
      invoiceId: "inv1",
      resolve: false,
    });
  });

  it("stamping: own while young, a problem once stuck", () => {
    expect(
      invoiceStateOf(order({ own: own("creating", ago(10_000)) }), ctx()),
    ).toMatchObject({ category: "own", text: "Timbrando…" });
    expect(
      invoiceStateOf(order({ own: own("creating", ago(120_000)) }), ctx()),
    ).toMatchObject({ category: "problem", resolve: true });
  });

  it("in a global, with the global's folio", () => {
    expect(
      invoiceStateOf(order({ globalId: "g1", globalFolio: "G-3" }), ctx()),
    ).toMatchObject({ category: "global", text: "En la global G-3" });
  });

  it("a refused stamp is a problem with its reason", () => {
    expect(
      invoiceStateOf(
        order({ hasBilling: true, failed: "RFC inválido" }),
        ctx(),
      ),
    ).toMatchObject({
      category: "problem",
      text: "No se timbró: RFC inválido",
      resolve: true,
    });
  });

  it("a refused stamp sent to the global waits for the global", () => {
    expect(
      invoiceStateOf(order({ failed: "RFC inválido" }), ctx()),
    ).toMatchObject({
      category: "global",
      text: "Va en la global",
      awaitsGlobal: true,
    });
  });

  it("billing data without invoice: to do, after the stamping grace", () => {
    expect(invoiceStateOf(order({ hasBilling: true }), ctx())).toMatchObject({
      category: "todo",
      tone: "warn",
      resolve: true,
    });
    expect(
      invoiceStateOf(
        order({ hasBilling: true, deliveredAt: ago(30_000) }),
        ctx(),
      ),
    ).toMatchObject({ category: "todo", tone: "neutral", resolve: false });
  });

  it("no billing data: awaits the global, the accountant's, or left out", () => {
    expect(invoiceStateOf(order(), ctx())).toMatchObject({
      category: "global",
      text: "Va en la global",
      awaitsGlobal: true,
    });
    expect(invoiceStateOf(order(), ctx({ globalFrom: "" }))).toMatchObject({
      text: "Global del contador",
      awaitsGlobal: false,
    });
    expect(invoiceStateOf(order({ month: "2026-09" }), ctx())).toMatchObject({
      text: "Global del contador",
    });
    expect(invoiceStateOf(order(), ctx({ liveGlobal: true }))).toMatchObject({
      category: "problem",
      text: "Quedó fuera de la global",
    });
  });
});

describe("monthMark", () => {
  const opts = {
    currentMonth: "2026-12",
    global: "due" as const,
    globalFrom: "2026-10",
  };
  const st = (o: Partial<MonthOrder>, c: Partial<MonthContext> = {}) =>
    invoiceStateOf(order(o), ctx(c));

  it("empty and current months", () => {
    expect(monthMark("2026-11", [], { ...opts, global: "empty" })).toBe(
      "empty",
    );
    expect(monthMark("2026-12", [], { ...opts, global: "open" })).toBe(
      "current",
    );
    expect(
      monthMark("2026-12", [st({ month: "2026-12" })], {
        ...opts,
        global: "open",
      }),
    ).toBe("current");
  });

  it("a closed month whose global isn't out needs attention", () => {
    expect(monthMark("2026-11", [st({})], opts)).toBe("attention");
    expect(
      monthMark("2026-11", [st({ globalId: "g1" })], {
        ...opts,
        global: "issued",
      }),
    ).toBe("done");
    expect(
      monthMark("2026-11", [st({ globalId: "g1" })], {
        ...opts,
        global: "stuck",
      }),
    ).toBe("attention");
  });

  it("problems and late invoices need attention, even this month", () => {
    expect(
      monthMark("2026-12", [st({ month: "2026-12", hasBilling: true })], opts),
    ).toBe("attention");
    expect(
      monthMark("2026-11", [st({ hasBilling: true, failed: "x" })], opts),
    ).toBe("attention");
  });

  it("a stuck or failed global needs attention even with no orders left", () => {
    expect(monthMark("2026-11", [], { ...opts, global: "stuck" })).toBe(
      "attention",
    );
    expect(monthMark("2026-11", [], { ...opts, global: "empty" })).toBe(
      "empty",
    );
  });

  it("accountant's months", () => {
    const acc = { ...opts, global: "accountant" as const };
    expect(monthMark("2026-09", [st({ month: "2026-09" })], acc)).toBe(
      "accountant",
    );
    expect(
      monthMark("2026-09", [st({ month: "2026-09", own: own("valid") })], acc),
    ).toBe("done");
    // A global issued in such a month: all invoiced.
    expect(
      monthMark("2026-09", [st({ month: "2026-09", globalId: "g1" })], {
        ...opts,
        global: "issued",
      }),
    ).toBe("done");
  });
});

describe("totalsByCategory", () => {
  it("counts and adds up each category", () => {
    const t = totalsByCategory([
      {
        state: invoiceStateOf(order({ own: own("valid") }), ctx()),
        totalCentavos: 100,
      },
      { state: invoiceStateOf(order(), ctx()), totalCentavos: 50 },
      { state: invoiceStateOf(order(), ctx()), totalCentavos: 25 },
    ]);
    expect(t.own).toEqual({ orders: 1, totalCentavos: 100 });
    expect(t.global).toEqual({ orders: 2, totalCentavos: 75 });
    expect(t.problem).toEqual({ orders: 0, totalCentavos: 0 });
  });
});

describe("globalStateOf", () => {
  const opts = {
    currentMonth: "2026-12",
    globalFrom: "2026-10",
    awaiting: 3,
    now,
  };

  it("issued, stamping and stuck", () => {
    expect(globalStateOf("2026-11", [global()], opts).kind).toBe("issued");
    expect(
      globalStateOf(
        "2026-11",
        [global({ status: "creating", createdAt: ago(5_000) })],
        opts,
      ).kind,
    ).toBe("stamping");
    expect(
      globalStateOf(
        "2026-11",
        [global({ status: "creating", createdAt: ago(120_000) })],
        opts,
      ),
    ).toEqual({ kind: "stuck", invoiceId: "g1" });
  });

  it("due once the month closed; open while it runs; failed shows why", () => {
    expect(globalStateOf("2026-11", [], opts).kind).toBe("due");
    expect(globalStateOf("2026-12", [], opts).kind).toBe("open");
    expect(
      globalStateOf(
        "2026-11",
        [global({ status: "failed", error: "Sin conexión" })],
        opts,
      ),
    ).toEqual({ kind: "failed", error: "Sin conexión" });
  });

  it("the accountant's months and months with nothing for it", () => {
    expect(globalStateOf("2026-09", [], opts).kind).toBe("accountant");
    expect(globalStateOf("2026-11", [], { ...opts, globalFrom: "" }).kind).toBe(
      "accountant",
    );
    expect(globalStateOf("2026-11", [], { ...opts, awaiting: 0 }).kind).toBe(
      "empty",
    );
    // This month: still open, whatever is waiting so far.
    expect(globalStateOf("2026-12", [], { ...opts, awaiting: 0 }).kind).toBe(
      "open",
    );
  });
});
