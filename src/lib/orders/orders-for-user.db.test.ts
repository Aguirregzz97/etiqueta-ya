import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@/lib/db";
import { designFile, order, orderLine, user } from "@/lib/db/schema";
import { claimGuestOrders, listOrdersForUser } from "./server";

const hasDb = Boolean(process.env.DATABASE_URL);
const me = crypto.randomUUID();
const someoneElse = crypto.randomUUID();
const orderIds: string[] = [];
const fileIds: string[] = [];

async function makeOrder(
  ownerUserId: string,
  status: "paid" | "pending" | "canceled" | "awaiting_payment",
  titles: string[] = [],
) {
  const id = crypto.randomUUID();
  orderIds.push(id);
  const db = getDb();
  await db.insert(order).values({
    id,
    status,
    ownerUserId,
    totalCentavos: 1000,
    paidAt: status === "paid" ? new Date() : null,
  });
  if (titles.length) {
    await db.insert(orderLine).values(
      titles.map((title, position) => ({
        id: crypto.randomUUID(),
        orderId: id,
        position,
        cartLineId: crypto.randomUUID(),
        kind: "digital-label",
        config: {},
        title,
        details: [],
        quantity: 1,
        unitCentavos: 500,
      })),
    );
  }
  return id;
}

describe.skipIf(!hasDb)("listOrdersForUser (database)", () => {
  beforeAll(async () => {
    await getDb()
      .insert(user)
      .values([
        { id: me, name: "Mis pedidos test", email: `${me}@example.com` },
        {
          id: someoneElse,
          name: "Other test",
          email: `${someoneElse}@example.com`,
        },
      ]);
  });
  afterAll(async () => {
    for (const id of orderIds) {
      await getDb().delete(order).where(eq(order.id, id));
    }
    for (const id of fileIds) {
      await getDb().delete(designFile).where(eq(designFile.id, id));
    }
    for (const id of [me, someoneElse]) {
      await getDb().delete(user).where(eq(user.id, id));
    }
  });

  it("lists only my placed orders, newest first, with their contents", async () => {
    const first = await makeOrder(me, "paid", ["Etiquetas A", "Etiquetas B"]);
    const second = await makeOrder(me, "awaiting_payment", ["Etiquetas C"]);
    await makeOrder(me, "pending", ["Abandonado"]);
    await makeOrder(me, "canceled");
    await makeOrder(someoneElse, "paid", ["Ajeno"]);

    const rows = await listOrdersForUser(me);
    expect(rows.map((r) => r.id)).toEqual([second, first]);
    expect(rows[1]).toMatchObject({
      status: "paid",
      stage: "new",
      lineCount: 2,
      firstTitle: "Etiquetas A",
    });
    expect(rows[0]).toMatchObject({ lineCount: 1, firstTitle: "Etiquetas C" });
    // Their lines have empty configs, so nothing can be ordered again.
    expect(rows.map((r) => r.againHref)).toEqual([null, null]);
  });

  it("moves a guest's orders and their designs to the account on sign-in", async () => {
    const db = getDb();
    const guestId = crypto.randomUUID();
    const ordered = crypto.randomUUID();
    const notOrdered = crypto.randomUUID();
    fileIds.push(ordered, notOrdered);
    for (const id of [ordered, notOrdered]) {
      await db.insert(designFile).values({
        id,
        ownerGuestId: guestId,
        pathname: `designs/${id}.pdf`,
        fileName: "x.pdf",
        format: "pdf",
        sizeBytes: 10,
      });
    }
    const orderId = crypto.randomUUID();
    orderIds.push(orderId);
    await db.insert(order).values({
      id: orderId,
      status: "paid",
      ownerGuestId: guestId,
      totalCentavos: 1000,
    });
    await db.insert(orderLine).values({
      id: crypto.randomUUID(),
      orderId,
      position: 0,
      cartLineId: crypto.randomUUID(),
      kind: "digital-label",
      config: {},
      title: "Etiquetas",
      details: [],
      quantity: 1,
      unitCentavos: 1000,
      designFileId: ordered,
    });

    await claimGuestOrders(me, guestId);

    const [o] = await db.select().from(order).where(eq(order.id, orderId));
    expect(o).toMatchObject({ ownerUserId: me, ownerGuestId: null });
    const files = await db
      .select()
      .from(designFile)
      .where(inArray(designFile.id, [ordered, notOrdered]));
    const byId = new Map(files.map((f) => [f.id, f]));
    expect(byId.get(ordered)).toMatchObject({
      ownerUserId: me,
      ownerGuestId: null,
    });
    // Uploads that were never ordered are left alone.
    expect(byId.get(notOrdered)).toMatchObject({
      ownerUserId: null,
      ownerGuestId: guestId,
    });
  });
});
