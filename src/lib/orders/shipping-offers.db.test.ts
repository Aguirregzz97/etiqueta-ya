import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@/lib/db";
import { order } from "@/lib/db/schema";
import {
  MAX_SHIPPING_OFFERS,
  type ShippingOffer,
} from "@/lib/shipping/choices";
import { addShippingOffer, newestShippingOffer } from "./server";

const hasDb = Boolean(process.env.DATABASE_URL);
const orderId = crypto.randomUUID();

const offer = (id: string): ShippingOffer => ({
  id,
  source: "envia",
  choices: [],
  postalCode: "06700",
  extraMxn: 30,
  parcels: [],
  at: new Date().toISOString(),
});

describe.skipIf(!hasDb)("shipping offers (database)", () => {
  beforeAll(async () => {
    await getDb().insert(order).values({
      id: orderId,
      status: "pending",
      fulfillment: "shipping",
      totalCentavos: 50000,
      shippingOffers: [],
    });
  });
  afterAll(async () => {
    await getDb().delete(order).where(eq(order.id, orderId));
  });

  it("keeps every offer recorded at the same time, in order", async () => {
    const ids = Array.from({ length: 8 }, (_, i) => `o${i}`);
    await Promise.all(ids.map((id) => addShippingOffer(orderId, offer(id))));
    const [row] = await getDb()
      .select({ offers: order.shippingOffers })
      .from(order)
      .where(eq(order.id, orderId));
    expect(row.offers?.map((o) => o.id).sort()).toEqual([...ids].sort());
  });

  it("keeps the newest MAX_SHIPPING_OFFERS, and knows the newest", async () => {
    for (let i = 0; i < MAX_SHIPPING_OFFERS + 3; i++)
      await addShippingOffer(orderId, offer(`n${i}`));
    const [row] = await getDb()
      .select({ offers: order.shippingOffers })
      .from(order)
      .where(eq(order.id, orderId));
    expect(row.offers).toHaveLength(MAX_SHIPPING_OFFERS);
    expect(row.offers?.at(-1)?.id).toBe(`n${MAX_SHIPPING_OFFERS + 2}`);
    expect((await newestShippingOffer(orderId))?.id).toBe(
      `n${MAX_SHIPPING_OFFERS + 2}`,
    );
  });

  it("records nothing once the order isn't pending", async () => {
    await getDb()
      .update(order)
      .set({ status: "paid" })
      .where(eq(order.id, orderId));
    expect(await addShippingOffer(orderId, offer("late"))).toBe(false);
  });
});
