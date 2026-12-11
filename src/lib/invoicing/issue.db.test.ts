// Invoicing end to end against Facturapi's test mode and the staging DB:
// an order with billing data gets its own invoice once; the month's global
// takes the rest; both cancel. Local only (needs FACTURAPI_KEY sk_test_…).
// Uses a long-past month so it never meets real orders' globals.
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { invoice, order, orderEvent, orderLine } from "@/lib/db/schema";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";

vi.mock("@/lib/settings/server", () => ({
  getSettingsStrict: async () => ({
    settings: {
      ...DEFAULT_SETTINGS,
      facturacion: { ...DEFAULT_SETTINGS.facturacion, globalFrom: "2021-01" },
    },
  }),
}));

const { saveCustomer } = await import("./facturapi");
const { cancelStampedInvoice, issueGlobalInvoice, issueOrderInvoice } =
  await import("./issue");
const { invoicesOfOrder, setOrderBilling } = await import("./server");

const live =
  Boolean(process.env.DATABASE_URL) &&
  (process.env.FACTURAPI_KEY ?? "").startsWith("sk_test_");

const MONTH = "2021-03";
const withBilling = crypto.randomUUID();
const toGlobal = crypto.randomUUID();
// Has billing data but no invoice yet when the global goes out.
const late = crypto.randomUUID();
const ids = [withBilling, toGlobal, late];

async function seed(id: string, totalCentavos: number) {
  const db = getDb();
  await db.insert(order).values({
    id,
    status: "paid",
    stage: "delivered",
    email: "cliente@example.com",
    name: "Cliente Prueba",
    totalCentavos,
    paidAt: new Date("2021-03-10T18:00:00Z"),
  });
  await db.insert(orderLine).values({
    id: crypto.randomUUID(),
    orderId: id,
    position: 0,
    cartLineId: crypto.randomUUID(),
    kind: "catalog",
    config: { slug: "hojas-laser", variantId: "30" },
    title: "Hojas láser",
    details: ["30 por hoja"],
    quantity: 1,
    unitCentavos: totalCentavos,
  });
  await db.insert(orderEvent).values({
    id: crypto.randomUUID(),
    orderId: id,
    kind: "advance",
    stage: "delivered",
    fromStage: "ready",
    createdAt: new Date("2021-03-15T18:00:00Z"),
  });
}

describe.skipIf(!live)("invoicing (Facturapi test mode)", () => {
  beforeAll(async () => {
    await seed(withBilling, 116_000);
    await seed(toGlobal, 58_000);
    await seed(late, 23_200);
    // SAT's test taxpayer.
    const billing = {
      rfc: "EKU9003173C9",
      legalName: "ESCUELA KEMPER URGATE",
      zip: "42501",
      taxSystem: "601",
      cfdiUse: "G03",
      email: "",
    };
    const { id, problems } = await saveCustomer(billing, {
      email: "cliente@example.com",
    });
    expect(problems).toEqual([]);
    expect(
      await setOrderBilling(withBilling, {
        ...billing,
        facturapiCustomerId: id,
      }),
    ).toBe(true);
    expect(
      await setOrderBilling(late, { ...billing, facturapiCustomerId: id }),
    ).toBe(true);
  }, 30_000);

  afterAll(async () => {
    // Cancel what was stamped, then drop the rows.
    const rows = await getDb()
      .select({ id: invoice.id, status: invoice.status })
      .from(invoice)
      .where(eq(invoice.month, MONTH));
    for (const r of rows)
      if (r.status === "valid") await cancelStampedInvoice(r.id, "02");
    await getDb().delete(invoice).where(eq(invoice.month, MONTH));
    await getDb().delete(order).where(inArray(order.id, ids));
  }, 60_000);

  it("stamps the order's own invoice once", async () => {
    const first = await issueOrderInvoice(withBilling, {
      byUserId: null,
      origin: "http://localhost:3000",
    });
    expect(first).toEqual({ ok: true });
    const { own } = await invoicesOfOrder(withBilling);
    expect(own).toHaveLength(1);
    expect(own[0]).toMatchObject({ status: "valid", totalCentavos: 116_000 });
    expect(own[0].uuid).toMatch(/^[0-9A-F-]{36}$/i);
    // The test address isn't mailed outside production: counted as sent.
    expect(own[0].emailedAt).not.toBeNull();

    const again = await issueOrderInvoice(withBilling, {
      byUserId: null,
      origin: "http://localhost:3000",
    });
    expect(again).toEqual({
      ok: false,
      message: "Este pedido ya tiene factura.",
    });
  }, 60_000);

  it("puts the rest in the month's global, once", async () => {
    const result = await issueGlobalInvoice(MONTH, { byUserId: null });
    expect(result).toEqual({ ok: true });
    expect((await invoicesOfOrder(toGlobal)).global).toMatchObject({
      status: "valid",
      totalCentavos: 58_000,
    });
    // The one with its own invoice isn't in it.
    expect((await invoicesOfOrder(withBilling)).global).toBeNull();
    expect(await issueGlobalInvoice(MONTH, { byUserId: null })).toEqual({
      ok: true,
      message: "La factura global de ese mes ya existe.",
    });
    // Once the global is out, the month's orders can't get their own.
    expect(
      await setOrderBilling(toGlobal, {
        rfc: "EKU9003173C9",
        legalName: "ESCUELA KEMPER URGATE",
        zip: "42501",
        taxSystem: "601",
        cfdiUse: "G03",
        email: "",
        facturapiCustomerId: "x",
      }),
    ).toBe(false);
  }, 120_000);

  it("leaves out an order with billing data, which can still get its own", async () => {
    expect((await invoicesOfOrder(late)).global).toBeNull();
    expect(
      await issueOrderInvoice(late, {
        byUserId: null,
        origin: "http://localhost:3000",
      }),
    ).toEqual({ ok: true });
    expect((await invoicesOfOrder(late)).own[0]).toMatchObject({
      status: "valid",
      totalCentavos: 23_200,
    });
  }, 60_000);

  it("refuses a month that isn't over", async () => {
    const result = await issueGlobalInvoice("2999-01", {
      byUserId: null,
      now: new Date("2999-01-15T12:00:00Z"),
    });
    expect(result.ok).toBe(false);
  });
});
