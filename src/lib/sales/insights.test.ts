import { describe, expect, it } from "vitest";
import type { SaleLine, SaleOrder } from "./aggregate";
import {
  choices,
  customerKey,
  customers,
  laserLabelsPrinted,
  sameGuest,
  type Customer,
} from "./insights";

const person = (extra: Partial<Customer> = {}): Customer => ({
  key: "k",
  name: null,
  email: null,
  userId: null,
  guestId: null,
  ...extra,
});

let n = 0;
function order(
  totalCentavos: number,
  customer: Customer | undefined,
  opts: { lines?: SaleLine[]; paidAt?: string; id?: string } = {},
): SaleOrder {
  const id = opts.id ?? `o${++n}`;
  return {
    id,
    paidAt: new Date(opts.paidAt ?? "2026-12-10T18:00:00Z"),
    totalCentavos,
    fulfillment: "pickup",
    stage: "new",
    lines: opts.lines ?? [],
    customer: customer && { ...customer, key: `${customer.key}:${id}` },
  };
}

const line = (
  kind: string,
  config: object,
  extra: Partial<SaleLine> = {},
): SaleLine => ({
  kind,
  title: "",
  config,
  quantity: 1,
  unitCentavos: 10_000,
  fixedCentavos: null,
  ...extra,
});

describe("customerKey", () => {
  it("prefers the account, then the email (any case), the guest, the order", () => {
    const base = { email: null, userId: null, guestId: null, orderId: "o1" };
    expect(customerKey({ ...base, email: "a@x.com", userId: "u" })).toBe(
      "user:u",
    );
    expect(
      customerKey({ ...base, email: " Ana@Mail.com ", guestId: "g" }),
    ).toBe("email:ana@mail.com");
    expect(customerKey({ ...base, guestId: "g" })).toBe("guest:g");
    expect(customerKey(base)).toBe("order:o1");
  });
});

describe("sameGuest", () => {
  it("is the same person unless both emails are known and differ", () => {
    expect(sameGuest("a@x.com", "a@x.com")).toBe(true);
    expect(sameGuest(null, "a@x.com")).toBe(true);
    expect(sameGuest("a@x.com", "b@x.com")).toBe(false);
  });
});

describe("customers", () => {
  it("counts people, not orders, and who came back", () => {
    const ana = person({ name: "Ana", email: "ana@mail.com" });
    const carla = person({ name: "Carla", userId: "old" });
    const r = customers(
      [
        order(50_000, ana),
        order(30_000, ana),
        order(20_000, person({ email: "beto@mail.com" })),
        order(100_000, carla),
        order(5_000, undefined),
      ],
      (c) => c.userId === "old",
    );
    expect(r.total).toBe(4);
    expect(r.returning).toBe(1);
    expect(r.new).toBe(3);
    expect(r.repeatInPeriod).toBe(1); // Ana: twice in the period
    expect(r.salesCentavos).toBe(205_000);
    expect(r.returningSalesCentavos).toBe(100_000);
    expect(r.top.map((c) => [c.label, c.orders, c.salesCentavos])).toEqual([
      ["Carla", 1, 100_000],
      ["Ana", 2, 80_000],
      ["beto@mail.com", 1, 20_000],
      ["Cliente sin nombre", 1, 5_000],
    ]);
  });

  it("one account is one person, whatever emails they typed", () => {
    const r = customers(
      [
        order(10_000, person({ userId: "u", email: "a@x.com" })),
        order(20_000, person({ userId: "u", email: "b@x.com" })),
        // A guest order with the second email: the same person too.
        order(5_000, person({ email: "B@x.com", guestId: "g" })),
      ],
      () => false,
    );
    expect(r.total).toBe(1);
    expect(r.top[0]).toMatchObject({ orders: 3, salesCentavos: 35_000 });
  });

  it("a shared browser's guest id only joins orders whose emails agree", () => {
    const r = customers(
      [
        order(10_000, person({ guestId: "office", email: "a@x.com" })),
        order(20_000, person({ guestId: "office", email: "b@x.com" })),
        // No email: joins the browser's earlier orders.
        order(5_000, person({ guestId: "solo" })),
        order(5_000, person({ guestId: "solo", email: "c@x.com" })),
      ],
      () => false,
    );
    expect(r.total).toBe(3);
  });

  it("names a customer by any of their orders' names before an email", () => {
    const r = customers(
      [
        order(10_000, person({ userId: "u", name: "Juan Pérez" }), {
          paidAt: "2026-12-01T18:00:00Z",
        }),
        order(10_000, person({ userId: "u", email: "juan@x.com" }), {
          paidAt: "2026-12-20T18:00:00Z",
        }),
      ],
      () => false,
    );
    expect(r.top[0]).toMatchObject({
      label: "Juan Pérez",
      email: "juan@x.com",
    });
  });
});

describe("laserLabelsPrinted", () => {
  it("rounds up to whole sheets and the frozen minimum", () => {
    expect(laserLabelsPrinted(5, 1, { minSheets: 10 })).toBe(10);
    expect(laserLabelsPrinted(301, 30, { minSheets: 10 })).toBe(330);
    // No frozen spec (older lines): whole sheets only.
    expect(laserLabelsPrinted(5, 30, null)).toBe(30);
    expect(laserLabelsPrinted(0, 30, { minSheets: 10 })).toBe(0);
  });
});

describe("choices", () => {
  const digital = (config: object) =>
    line("digital-label", {
      material: "bopp-white",
      laminate: "matte",
      shape: "rounded",
      widthIn: 3,
      heightIn: 2,
      ...config,
    });
  const c = choices([
    order(0, undefined, {
      lines: [
        digital({ labels: 1000 }),
        // A second line of the same order: still one order.
        digital({
          labels: 500,
          laminate: "none",
          shape: "circle",
          widthIn: 2,
          heightIn: 2,
        }),
        line(
          "laser-label",
          { formatId: "30", print: "bw", labels: 300 },
          {
            printSpec: { minSheets: 10 },
          },
        ),
        line("catalog", { slug: "hojas-laser", variantId: "30" }),
      ],
    }),
    order(0, undefined, {
      lines: [
        digital({ labels: 2000 }),
        line("laser-label", { formatId: "30", print: "color", labels: 600 }),
      ],
    }),
  ]);

  it("weighs digital choices by labels and counts distinct orders", () => {
    expect(c.digital.material).toEqual([
      { label: "BOPP blanco", orders: 2, labels: 3500 },
    ]);
    expect(
      c.digital.laminate.map((r) => [r.label, r.labels, r.orders]),
    ).toEqual([
      ["Laminado mate", 3000, 2],
      ["Sin laminar", 500, 1],
    ]);
    expect(c.digital.sizes.map((r) => r.label)).toEqual(["3 × 2 in", "Ø 2 in"]);
  });

  it("counts laser labels printed (whole sheets, the minimum); ignores the Tienda", () => {
    // 300 asked with a 10-sheet minimum of 30: 300; 600 with no spec: 600.
    expect(c.laser.formats).toEqual([
      { label: "30 por hoja", orders: 2, labels: 900 },
    ]);
    expect(c.laser.print.map((r) => [r.label, r.labels])).toEqual([
      ["A color", 600],
      ["Blanco y negro", 300],
    ]);
  });
});
