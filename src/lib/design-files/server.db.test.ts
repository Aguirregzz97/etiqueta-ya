import { eq, inArray } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { getDb } from "@/lib/db";
import { designFile, order, orderLine, user } from "@/lib/db/schema";

// Signed in as `viewerId` when set. getStaff() reads the role from the
// database, so as() writes it there too.
let signedIn = false;
const viewerId = crypto.randomUUID();
vi.mock("@/lib/auth/server", () => ({
  getSession: async () => (signedIn ? { user: { id: viewerId } } : null),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
}));

const { findViewableDesignFile } = await import("./server");

const hasDb = Boolean(process.env.DATABASE_URL);
const ownerId = crypto.randomUUID();
const orderedId = crypto.randomUUID();
const looseId = crypto.randomUUID();
const mineId = crypto.randomUUID();
const orderId = crypto.randomUUID();

async function as(role: string | null) {
  signedIn = role !== null;
  if (role)
    await getDb().update(user).set({ role }).where(eq(user.id, viewerId));
}

function file(id: string) {
  return {
    id,
    ownerUserId: ownerId,
    pathname: `designs/${id}.pdf`,
    fileName: "x.pdf",
    format: "pdf",
    sizeBytes: 10,
  };
}

describe.skipIf(!hasDb)("findViewableDesignFile (database)", () => {
  beforeAll(async () => {
    const db = getDb();
    await db.insert(user).values([
      { id: ownerId, name: "Owner DB test", email: `${ownerId}@example.com` },
      {
        id: viewerId,
        name: "Viewer DB test",
        email: `${viewerId}@example.com`,
      },
    ]);
    await db
      .insert(designFile)
      .values([
        file(orderedId),
        file(looseId),
        { ...file(mineId), ownerUserId: viewerId },
      ]);
    await db.insert(order).values({
      id: orderId,
      status: "paid",
      ownerUserId: ownerId,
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
      designFileId: orderedId,
    });
  });
  afterAll(async () => {
    const db = getDb();
    await db.delete(order).where(eq(order.id, orderId));
    await db
      .delete(designFile)
      .where(inArray(designFile.id, [orderedId, looseId, mineId]));
    await db.delete(user).where(inArray(user.id, [ownerId, viewerId]));
  });
  beforeEach(() => {
    signedIn = false;
  });

  it("lets staff open an ordered file", async () => {
    await as("staff");
    expect((await findViewableDesignFile(orderedId))?.id).toBe(orderedId);
    await as("owner");
    expect((await findViewableDesignFile(orderedId))?.id).toBe(orderedId);
  });
  it("hides a file nobody ordered, even from staff", async () => {
    await as("staff");
    expect(await findViewableDesignFile(looseId)).toBeNull();
  });
  it("hides ordered files from other customers and guests", async () => {
    await as("customer");
    expect(await findViewableDesignFile(orderedId)).toBeNull();
    await as(null);
    expect(await findViewableDesignFile(orderedId)).toBeNull();
  });

  it("marks the owner's design used, at most once a day", async () => {
    const db = getDb();
    const lastUsed = async () =>
      (
        await db
          .select({ at: designFile.lastUsedAt })
          .from(designFile)
          .where(eq(designFile.id, mineId))
      )[0].at;
    const setLastUsed = (at: Date) =>
      db
        .update(designFile)
        .set({ lastUsedAt: at })
        .where(eq(designFile.id, mineId));

    await as("customer");
    expect((await findViewableDesignFile(mineId))?.id).toBe(mineId);
    expect(await lastUsed()).not.toBeNull();

    const hoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
    await setLastUsed(hoursAgo);
    await findViewableDesignFile(mineId);
    expect(await lastUsed()).toEqual(hoursAgo);

    const daysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
    await setLastUsed(daysAgo);
    await findViewableDesignFile(mineId);
    expect((await lastUsed())!.getTime()).toBeGreaterThan(hoursAgo.getTime());
  });

  it("doesn't mark it used when staff open it", async () => {
    await getDb()
      .update(designFile)
      .set({ lastUsedAt: null })
      .where(eq(designFile.id, orderedId));
    await as("staff");
    await findViewableDesignFile(orderedId);
    const [row] = await getDb()
      .select({ at: designFile.lastUsedAt })
      .from(designFile)
      .where(eq(designFile.id, orderedId));
    expect(row.at).toBeNull();
  });
});
