import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { getDb } from "@/lib/db";
import { designFile, order, orderLine, user } from "@/lib/db/schema";

const hasDb = Boolean(process.env.DATABASE_URL);
const userId = crypto.randomUUID();
const fileId = crypto.randomUUID();
const orderId = crypto.randomUUID();

describe.skipIf(!hasDb)("deleting a user (database)", () => {
  afterAll(async () => {
    await getDb().delete(order).where(eq(order.id, orderId));
    await getDb().delete(designFile).where(eq(designFile.id, fileId));
    await getDb().delete(user).where(eq(user.id, userId));
  });

  it("works when their design is in a paid order, and keeps the file", async () => {
    const db = getDb();
    await db.insert(user).values({
      id: userId,
      name: "Delete DB test",
      email: `${userId}@example.com`,
    });
    await db.insert(designFile).values({
      id: fileId,
      ownerUserId: userId,
      pathname: `designs/${fileId}.pdf`,
      fileName: "x.pdf",
      format: "pdf",
      sizeBytes: 10,
    });
    await db.insert(order).values({
      id: orderId,
      status: "paid",
      ownerUserId: userId,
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
      designFileId: fileId,
    });

    await db.delete(user).where(eq(user.id, userId));

    const [file] = await db
      .select()
      .from(designFile)
      .where(eq(designFile.id, fileId));
    expect(file).toMatchObject({ ownerUserId: null, ownerGuestId: null });
    const [kept] = await db.select().from(order).where(eq(order.id, orderId));
    expect(kept.ownerUserId).toBeNull();
  });
});
