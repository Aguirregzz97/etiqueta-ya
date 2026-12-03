import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@/lib/db";
import { order, orderEvent, orderLine, user } from "@/lib/db/schema";
import { listAdminOrders } from "./admin";
import {
  ensurePaidEvent,
  isResendableEvent,
  latestRefundFrom,
  listEvents,
  moveStage,
} from "./events";

const hasDb = Boolean(process.env.DATABASE_URL);
const userId = crypto.randomUUID();
const orderIds: string[] = [];

async function emailProblemFor(id: string) {
  const [row] = await getDb().select().from(order).where(eq(order.id, id));
  const rows = await listAdminOrders({
    stage: "new",
    q: String(row.number),
    limit: 5,
  });
  return rows.find((r) => r.id === id)?.emailProblem;
}

async function makeOrder(status: "paid" | "pending" = "paid") {
  const id = crypto.randomUUID();
  orderIds.push(id);
  await getDb().insert(order).values({
    id,
    status,
    ownerGuestId: crypto.randomUUID(),
    totalCentavos: 1000,
    notifiedAt: new Date(),
  });
  return id;
}

describe.skipIf(!hasDb)("order events (database)", () => {
  beforeAll(async () => {
    await getDb()
      .insert(user)
      .values({
        id: userId,
        name: "Staff DB test",
        email: `${userId}@example.com`,
        role: "staff",
      });
  });
  afterAll(async () => {
    for (const id of orderIds) {
      await getDb().delete(order).where(eq(order.id, id));
    }
    await getDb().delete(user).where(eq(user.id, userId));
  });

  it("lets exactly one of two simultaneous moves win", async () => {
    const id = await makeOrder();
    const move = () =>
      moveStage({
        orderId: id,
        from: "new",
        to: "in_production",
        kind: "advance",
        byUserId: userId,
      });
    const results = await Promise.all([move(), move()]);
    expect(results.filter(Boolean)).toHaveLength(1);
    const [row] = await getDb().select().from(order).where(eq(order.id, id));
    expect(row.stage).toBe("in_production");
    const events = await getDb()
      .select()
      .from(orderEvent)
      .where(eq(orderEvent.orderId, id));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      kind: "advance",
      stage: "in_production",
      fromStage: "new",
    });
  });

  it("does not move an order that isn't paid", async () => {
    const id = await makeOrder("pending");
    expect(
      await moveStage({
        orderId: id,
        from: "new",
        to: "in_production",
        kind: "advance",
        byUserId: userId,
      }),
    ).toBeNull();
  });

  it("records one paid event however many times it is ensured", async () => {
    const id = await makeOrder();
    await ensurePaidEvent(id);
    await ensurePaidEvent(id);
    const events = await listEvents(id);
    expect(events.filter((e) => e.kind === "paid")).toHaveLength(1);
  });

  it("remembers where a refund came from", async () => {
    const id = await makeOrder();
    await moveStage({
      orderId: id,
      from: "new",
      to: "in_production",
      kind: "advance",
      byUserId: userId,
    });
    await moveStage({
      orderId: id,
      from: "in_production",
      to: "refunded",
      kind: "refund",
      byUserId: userId,
    });
    expect(await latestRefundFrom(id)).toBe("in_production");
    const events = await listEvents(id);
    expect(events.at(-1)?.byName).toBe("Staff DB test");
  });

  it("does not flag or resend an unsent advance event after an undo", async () => {
    const id = await makeOrder();
    await ensurePaidEvent(id);
    await getDb()
      .update(orderEvent)
      .set({ emailSentAt: new Date() })
      .where(eq(orderEvent.orderId, id));
    const advanceId = await moveStage({
      orderId: id,
      from: "new",
      to: "in_production",
      kind: "advance",
      byUserId: userId,
    });
    expect(advanceId).toBeTruthy();
    // Latest event, unsent: a problem, and resendable.
    expect(await emailProblemFor(id)).toBe(true);
    expect(await isResendableEvent(advanceId!)).toBe(true);
    await moveStage({
      orderId: id,
      from: "in_production",
      to: "new",
      kind: "undo",
      byUserId: userId,
    });
    expect(await emailProblemFor(id)).toBe(false);
    expect(await isResendableEvent(advanceId!)).toBe(false);
  });

  it("keeps an unsent paid event resendable and a problem", async () => {
    const id = await makeOrder();
    await ensurePaidEvent(id);
    const [paid] = await listEvents(id);
    expect(await emailProblemFor(id)).toBe(true);
    expect(await isResendableEvent(paid.id)).toBe(true);
    await moveStage({
      orderId: id,
      from: "new",
      to: "in_production",
      kind: "advance",
      byUserId: userId,
    });
    expect(await isResendableEvent(paid.id)).toBe(true);
    expect(await emailProblemFor(id)).toBe(true);
  });
});

describe.skipIf(!hasDb)("admin order list (database)", () => {
  afterAll(async () => {
    for (const id of orderIds) {
      await getDb().delete(order).where(eq(order.id, id));
    }
  });

  it("counts each order's own lines", async () => {
    const id = await makeOrder();
    await getDb()
      .insert(orderLine)
      .values(
        [0, 1].map((position) => ({
          id: crypto.randomUUID(),
          orderId: id,
          position,
          cartLineId: crypto.randomUUID(),
          kind: "digital-label",
          config: {},
          title: "Etiquetas",
          details: [],
          quantity: 1,
          unitCentavos: 500,
        })),
      );
    const [row] = await getDb().select().from(order).where(eq(order.id, id));
    const rows = await listAdminOrders({
      stage: "new",
      q: String(row.number),
      limit: 5,
    });
    expect(rows.find((r) => r.id === id)?.lineCount).toBe(2);
  });
});
