import { eq, inArray } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { getDb } from "@/lib/db";
import { settingsVersion, user } from "@/lib/db/schema";
import { DEFAULT_SETTINGS } from "./schema";
import {
  getSettings,
  insertSettingsVersion,
  listSettingsVersions,
} from "./server";

const hasDb = Boolean(process.env.DATABASE_URL);
const userId = crypto.randomUUID();
const inserted: number[] = [];

describe.skipIf(!hasDb)("settings versions (database)", () => {
  afterAll(async () => {
    if (inserted.length)
      await getDb()
        .delete(settingsVersion)
        .where(inArray(settingsVersion.id, inserted));
    await getDb().delete(user).where(eq(user.id, userId));
  });

  it("saves on top of the newest version, rejects stale saves, and restores", async () => {
    await getDb()
      .insert(user)
      .values({
        id: userId,
        name: "Settings DB test",
        email: `${userId}@example.com`,
      });
    const start = await getSettings();

    const changed = structuredClone(DEFAULT_SETTINGS);
    changed.laser.utilidad = 0.12;
    const first = await insertSettingsVersion({
      settings: changed,
      baseVersion: start.version,
      userId,
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    inserted.push(first.id);

    const stale = await insertSettingsVersion({
      settings: DEFAULT_SETTINGS,
      baseVersion: start.version,
      userId,
    });
    expect(stale).toEqual({ ok: false, error: "stale" });

    const history = await listSettingsVersions(5);
    expect(history[0]).toMatchObject({
      id: first.id,
      createdByName: "Settings DB test",
    });
    expect(history[0].settings.laser.utilidad).toBe(0.12);

    const restored = await insertSettingsVersion({
      settings: DEFAULT_SETTINGS,
      baseVersion: first.id,
      userId,
      restoredFrom: start.version ?? undefined,
    });
    expect(restored.ok).toBe(true);
    if (restored.ok) inserted.push(restored.id);
  });
});
