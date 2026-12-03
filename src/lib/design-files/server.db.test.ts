import { eq } from "drizzle-orm";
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

let role: string | null = null;
vi.mock("@/lib/auth/server", () => ({
  getSession: async () =>
    role ? { user: { id: "someone-else", role } } : null,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
}));

const { findViewableDesignFile } = await import("./server");

const hasDb = Boolean(process.env.DATABASE_URL);
const ownerId = crypto.randomUUID();
const orderedId = crypto.randomUUID();
const looseId = crypto.randomUUID();
const orderId = crypto.randomUUID();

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
    await db.insert(user).values({
      id: ownerId,
      name: "Owner DB test",
      email: `${ownerId}@example.com`,
    });
    await db.insert(designFile).values([file(orderedId), file(looseId)]);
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
    await db.delete(designFile).where(eq(designFile.ownerUserId, ownerId));
    await db.delete(user).where(eq(user.id, ownerId));
  });
  beforeEach(() => {
    role = null;
  });

  it("lets staff open an ordered file", async () => {
    role = "staff";
    expect((await findViewableDesignFile(orderedId))?.id).toBe(orderedId);
    role = "owner";
    expect((await findViewableDesignFile(orderedId))?.id).toBe(orderedId);
  });
  it("hides a file nobody ordered, even from staff", async () => {
    role = "staff";
    expect(await findViewableDesignFile(looseId)).toBeNull();
  });
  it("hides ordered files from other customers and guests", async () => {
    role = "customer";
    expect(await findViewableDesignFile(orderedId)).toBeNull();
    role = null;
    expect(await findViewableDesignFile(orderedId)).toBeNull();
  });
});
