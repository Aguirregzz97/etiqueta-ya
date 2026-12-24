import { and, eq, inArray, like } from "drizzle-orm";
// Rows are removed by owner after the run (every guest here is fresh).
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { designFile } from "@/lib/db/schema";
import { UPLOAD_LIMITS } from "./rate-limit";

vi.mock("@/lib/auth/server", () => ({ getSession: async () => null }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
}));

const { hashIp, prepareDesignRow } = await import("./server");

const hasDb = Boolean(process.env.DATABASE_URL);
const guestId = crypto.randomUUID();
const busyGuest = crypto.randomUUID();
const rushGuest = crypto.randomUUID();
const ipHash = hashIp(`198.51.100.${Math.floor(Math.random() * 250)}`)!;
const MB = 1024 * 1024;
const now = new Date();

function row(owner: string, minutesAgo: number, sizeBytes: number) {
  const id = crypto.randomUUID();
  return {
    id,
    ownerGuestId: owner,
    pathname: `designs/${id}.pdf`,
    fileName: "limit-test.pdf",
    format: "pdf",
    sizeBytes,
    ipHash,
    createdAt: new Date(now.getTime() - minutesAgo * 60_000),
  };
}

function fresh(owner: string, hash: string | null) {
  const id = crypto.randomUUID();
  return {
    id,
    ownerGuestId: owner,
    pathname: `designs/${id}.pdf`,
    fileName: "limit-test.pdf",
    format: "pdf",
    sizeBytes: 1 * MB,
    ipHash: hash,
  };
}

describe.skipIf(!hasDb)("prepareDesignRow (database)", () => {
  beforeAll(async () => {
    await getDb()
      .insert(designFile)
      .values([
        row(guestId, 5, 10 * MB),
        row(guestId, 30, 20 * MB),
        // Outside the hour: not counted.
        row(guestId, 90, 40 * MB),
        ...Array.from({ length: UPLOAD_LIMITS.perOwner }, () =>
          row(busyGuest, 10, 1 * MB),
        ),
      ]);
  });

  afterAll(async () => {
    await getDb()
      .delete(designFile)
      .where(inArray(designFile.ownerGuestId, [guestId, busyGuest, rushGuest]));
  });

  it("creates the row while under the limits", async () => {
    const next = fresh(guestId, ipHash);
    expect(await prepareDesignRow(next, now)).toEqual({ ok: true });
    const [saved] = await getDb()
      .select()
      .from(designFile)
      .where(eq(designFile.id, next.id));
    expect(saved?.ipHash).toBe(ipHash);
  });

  it("refuses past the owner's hourly files, and leaves no row", async () => {
    const next = fresh(busyGuest, null);
    const result = await prepareDesignRow(next, now);
    expect(result).toMatchObject({
      ok: false,
      recent: { ownerFiles: UPLOAD_LIMITS.perOwner, ip: null },
    });
    const rows = await getDb()
      .select()
      .from(designFile)
      .where(eq(designFile.id, next.id));
    expect(rows).toHaveLength(0);
  });

  it("requests sent at the same moment queue up: no more than the limit", async () => {
    const attempts = UPLOAD_LIMITS.perOwner + 5;
    const results = await Promise.all(
      Array.from({ length: attempts }, () =>
        prepareDesignRow(fresh(rushGuest, null)),
      ),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(UPLOAD_LIMITS.perOwner);
    const rows = await getDb()
      .select({ id: designFile.id })
      .from(designFile)
      .where(
        and(
          eq(designFile.ownerGuestId, rushGuest),
          like(designFile.fileName, "limit-test%"),
        ),
      );
    expect(rows).toHaveLength(UPLOAD_LIMITS.perOwner);
  });

  it("hashes addresses with the key, never storing them", () => {
    expect(hashIp("203.0.113.7")).toMatch(/^[0-9a-f]{32}$/);
    expect(hashIp("203.0.113.7")).not.toBe(hashIp("203.0.113.8"));
    const secret = process.env.BETTER_AUTH_SECRET;
    delete process.env.BETTER_AUTH_SECRET;
    try {
      expect(hashIp("203.0.113.7")).toBeNull();
    } finally {
      process.env.BETTER_AUTH_SECRET = secret;
    }
  });
});
