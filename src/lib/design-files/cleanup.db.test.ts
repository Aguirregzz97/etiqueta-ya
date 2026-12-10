import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { cartItem, designFile, order, orderLine, user } from "@/lib/db/schema";
import { isForeignKeyViolation } from "@/lib/db/errors";
import { cleanupCutoffs } from "./cleanup-rules";

vi.mock("@/lib/auth/server", () => ({ getSession: async () => null }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
}));

const { deleteUnusedDesignRows } = await import("./cleanup");
const { insertOrder } = await import("@/lib/orders/server");

const hasDb = Boolean(process.env.DATABASE_URL);
// Everything happens in 2000, so the cutoffs never reach real staging rows.
const now = new Date("2000-03-01T00:00:00Z");
const cutoffs = cleanupCutoffs(now);
const userId = crypto.randomUUID();
const orderId = crypto.randomUUID();
const id = {
  oldUnused: crypto.randomUUID(),
  recent: crypto.randomUUID(),
  ordered: crypto.randomUUID(),
  inCart: crypto.randomUUID(),
  unfinishedOld: crypto.randomUUID(),
  unfinishedRecent: crypto.randomUUID(),
  usedRecently: crypto.randomUUID(),
};
const all = Object.values(id);

function file(
  fileId: string,
  uploadedAt: Date | null,
  createdAt: Date,
  lastUsedAt: Date | null = null,
) {
  return {
    lastUsedAt,
    id: fileId,
    ownerUserId: userId,
    pathname: `designs/${fileId}.pdf`,
    fileName: "x.pdf",
    format: "pdf",
    sizeBytes: 10,
    uploadedAt,
    createdAt,
  };
}

const d = (s: string) => new Date(`2000-${s}Z`);

describe.skipIf(!hasDb)("deleteUnusedDesignRows (database)", () => {
  beforeAll(async () => {
    const db = getDb();
    await db.insert(user).values({
      id: userId,
      name: "Cleanup DB test",
      email: `${userId}@example.com`,
    });
    await db.insert(designFile).values([
      file(id.oldUnused, d("01-01T00:00:00"), d("01-01T00:00:00")),
      file(id.recent, d("02-20T00:00:00"), d("02-20T00:00:00")),
      file(id.ordered, d("01-01T00:00:00"), d("01-01T00:00:00")),
      file(id.inCart, d("01-01T00:00:00"), d("01-01T00:00:00")),
      file(id.unfinishedOld, null, d("02-27T00:00:00")),
      file(id.unfinishedRecent, null, d("02-29T12:00:00")),
      // Uploaded long ago, but its owner opened the cart last week.
      file(
        id.usedRecently,
        d("01-01T00:00:00"),
        d("01-01T00:00:00"),
        d("02-22T00:00:00"),
      ),
    ]);
    await db.insert(order).values({
      id: orderId,
      status: "canceled",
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
      designFileId: id.ordered,
    });
    await db.insert(cartItem).values({
      id: crypto.randomUUID(),
      userId,
      kind: "laser-label",
      config: { design: { designFileId: id.inCart } },
      quantity: 1,
    });
  });
  afterAll(async () => {
    const db = getDb();
    await db.delete(order).where(eq(order.id, orderId));
    await db.delete(designFile).where(inArray(designFile.id, all));
    await db.delete(user).where(eq(user.id, userId));
  });

  const expected = [
    `designs/${id.oldUnused}.pdf`,
    `designs/${id.unfinishedOld}.pdf`,
  ];

  it("a dry run lists the unused designs and deletes nothing", async () => {
    expect((await deleteUnusedDesignRows(cutoffs, 500, true)).sort()).toEqual(
      expected.sort(),
    );
    const left = await getDb()
      .select({ id: designFile.id })
      .from(designFile)
      .where(inArray(designFile.id, all));
    expect(left).toHaveLength(all.length);
  });

  it("deletes old unused and abandoned uploads; keeps ordered, carted and recent ones", async () => {
    expect((await deleteUnusedDesignRows(cutoffs)).sort()).toEqual(
      expected.sort(),
    );
    const left = await getDb()
      .select({ id: designFile.id })
      .from(designFile)
      .where(inArray(designFile.id, all));
    expect(left.map((r) => r.id).sort()).toEqual(
      [
        id.recent,
        id.ordered,
        id.inCart,
        id.unfinishedRecent,
        id.usedRecently,
      ].sort(),
    );
  });

  it("an order for a design deleted meanwhile fails as a foreign key violation", async () => {
    const failed = await insertOrder({
      id: crypto.randomUUID(),
      ownerUserId: userId,
      ownerGuestId: null,
      email: null,
      totalCentavos: 1000,
      fulfillment: "pickup",
      shippingCentavos: 0,
      shippingPostalCode: null,
      shippingOffers: null,
      lines: [
        {
          cartLineId: crypto.randomUUID(),
          position: 0,
          kind: "digital-label",
          config: {},
          title: "Etiquetas",
          details: [],
          quantity: 1,
          unitCentavos: 1000,
          designFileId: id.oldUnused, // deleted by the test above
          fixedCentavos: 0,
          printSpec: null,
        },
      ],
    }).then(
      () => null,
      (error: unknown) => error,
    );
    expect(isForeignKeyViolation(failed)).toBe(true);
  });
});
