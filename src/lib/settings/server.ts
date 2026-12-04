import "server-only";
import { desc, eq } from "drizzle-orm";
import { cache } from "react";
import { getDb } from "@/lib/db";
import { settingsVersion, user } from "@/lib/db/schema";
import { DEFAULT_SETTINGS, parseStoredSettings, type Settings } from "./schema";

async function readSettings(): Promise<{
  version: number | null;
  settings: Settings;
}> {
  const [row] = await getDb()
    .select({ id: settingsVersion.id, data: settingsVersion.data })
    .from(settingsVersion)
    .orderBy(desc(settingsVersion.id))
    .limit(1);
  return row
    ? { version: row.id, settings: parseStoredSettings(row.data) }
    : { version: null, settings: DEFAULT_SETTINGS };
}

/** Strict read for money paths (checkout): throws instead of using defaults. */
export const getSettingsStrict = cache(readSettings);

/** The settings in use: the newest version, or the defaults. Once per request. */
export const getSettings = cache(
  async (): Promise<{ version: number | null; settings: Settings }> => {
    try {
      return await getSettingsStrict();
    } catch (error) {
      // Pages must still render (e.g. builds without DATABASE_URL).
      console.error("settings: could not read, using defaults:", error);
      return { version: null, settings: DEFAULT_SETTINGS };
    }
  },
);

export interface SettingsVersion {
  id: number;
  createdAt: Date;
  createdByName: string | null;
  restoredFrom: number | null;
  settings: Settings;
}

export async function listSettingsVersions(
  limit = 50,
): Promise<SettingsVersion[]> {
  const rows = await getDb()
    .select({
      id: settingsVersion.id,
      createdAt: settingsVersion.createdAt,
      createdByName: user.name,
      restoredFrom: settingsVersion.restoredFrom,
      data: settingsVersion.data,
    })
    .from(settingsVersion)
    .leftJoin(user, eq(user.id, settingsVersion.createdBy))
    .orderBy(desc(settingsVersion.id))
    .limit(limit);
  return rows.map(({ data, ...r }) => ({
    ...r,
    settings: parseStoredSettings(data),
  }));
}

export async function getSettingsVersion(id: number): Promise<Settings | null> {
  const [row] = await getDb()
    .select({ data: settingsVersion.data })
    .from(settingsVersion)
    .where(eq(settingsVersion.id, id))
    .limit(1);
  return row ? parseStoredSettings(row.data) : null;
}

function isUniqueViolation(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
}

export async function insertSettingsVersion(args: {
  settings: Settings;
  baseVersion: number | null;
  userId: string;
  restoredFrom?: number;
}): Promise<{ ok: true; id: number } | { ok: false; error: "stale" }> {
  try {
    const [row] = await getDb()
      .insert(settingsVersion)
      .values({
        data: args.settings,
        baseVersion: args.baseVersion ?? 0,
        createdBy: args.userId,
        restoredFrom: args.restoredFrom ?? null,
      })
      .returning({ id: settingsVersion.id });
    return { ok: true, id: row.id };
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, error: "stale" };
    throw error;
  }
}
