import "server-only";
import { desc, eq } from "drizzle-orm";
import { cache } from "react";
import { getDb } from "@/lib/db";
import { settingsVersion, user } from "@/lib/db/schema";
import {
  storedSettings,
  DEFAULT_SETTINGS,
  parseStoredSettings,
  readStoredSettings,
  type Settings,
} from "./schema";

export interface CurrentSettings {
  version: number | null;
  settings: Settings;
  /** The newest version fails today's rules; `settings` are the defaults. */
  storedInvalid?: true;
}

const readSettings = cache(async (): Promise<CurrentSettings> => {
  const [row] = await getDb()
    .select({ id: settingsVersion.id, data: settingsVersion.data })
    .from(settingsVersion)
    .orderBy(desc(settingsVersion.id))
    .limit(1);
  if (!row) return { version: null, settings: DEFAULT_SETTINGS };
  const settings = readStoredSettings(row.data);
  return settings
    ? { version: row.id, settings }
    : { version: row.id, settings: DEFAULT_SETTINGS, storedInvalid: true };
});

/**
 * Strict read for money paths (checkout) and the admin page: throws when the
 * database can't be read or the version in use fails today's rules, instead
 * of using the defaults.
 */
export async function getSettingsStrict(): Promise<CurrentSettings> {
  const current = await readSettings();
  if (current.storedInvalid) {
    throw new Error(`settings: version ${current.version} is invalid`);
  }
  return current;
}

/** The settings in use: the newest version, or the defaults. Once per request. */
export const getSettings = cache(async (): Promise<CurrentSettings> => {
  try {
    const current = await readSettings();
    if (current.storedInvalid) {
      console.error(
        `settings: version ${current.version} is invalid, using defaults`,
      );
    }
    return current;
  } catch (error) {
    // Pages must still render (e.g. builds without DATABASE_URL).
    console.error("settings: could not read, using defaults:", error);
    return { version: null, settings: DEFAULT_SETTINGS };
  }
});

export interface SettingsVersion {
  id: number;
  createdAt: Date;
  createdByName: string | null;
  restoredFrom: number | null;
  settings: Settings;
  /** Fails today's rules: shown, but can't be restored. */
  invalid: boolean;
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
  return rows.map(({ data, ...r }) => {
    const settings = readStoredSettings(data);
    return {
      ...r,
      settings: settings ?? parseStoredSettings(data),
      invalid: settings === null,
    };
  });
}

/**
 * A stored version: missing, invalid under today's rules, or its settings,
 * with fields it lacks taken from `base` (the defaults unless given).
 */
export async function getSettingsVersion(
  id: number,
  base?: Settings,
): Promise<{ found: false } | { found: true; settings: Settings | null }> {
  const [row] = await getDb()
    .select({ data: settingsVersion.data })
    .from(settingsVersion)
    .where(eq(settingsVersion.id, id))
    .limit(1);
  return row
    ? { found: true, settings: readStoredSettings(row.data, base) }
    : { found: false };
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
        data: storedSettings(args.settings),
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
