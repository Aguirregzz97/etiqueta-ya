import "server-only";
import { desc, eq } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { getDb } from "@/lib/db";
import { settingsVersion, user } from "@/lib/db/schema";
import { showInternalCosts } from "@/lib/internal-costs";
import { SETTINGS_TAG } from "./cache-tag";
import { publicSettingsOf, type PublicSettings } from "./public";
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

interface StoredRow {
  id: number;
  data: unknown;
}

async function newestRow(): Promise<StoredRow | null> {
  const [row] = await getDb()
    .select({ id: settingsVersion.id, data: settingsVersion.data })
    .from(settingsVersion)
    .orderBy(desc(settingsVersion.id))
    .limit(1);
  return row ?? null;
}

// The stored row, not the parsed settings: the cache outlives deployments,
// and each build must fill in the fields it added since.
const cachedNewestRow = unstable_cache(newestRow, ["settings-newest-row"], {
  tags: [SETTINGS_TAG],
  revalidate: 6 * 60 * 60,
});

function currentFrom(row: StoredRow | null): CurrentSettings {
  if (!row) return { version: null, settings: DEFAULT_SETTINGS };
  const settings = readStoredSettings(row.data);
  return settings
    ? { version: row.id, settings }
    : { version: row.id, settings: DEFAULT_SETTINGS, storedInvalid: true };
}

const readSettings = cache(async () => currentFrom(await newestRow()));

/** Pages must still render (e.g. builds without DATABASE_URL). */
async function orDefaults(
  read: () => Promise<CurrentSettings>,
): Promise<CurrentSettings> {
  try {
    const current = await read();
    if (current.storedInvalid) {
      console.error(
        `settings: version ${current.version} is invalid, using defaults`,
      );
    }
    return current;
  } catch (error) {
    console.error("settings: could not read, using defaults:", error);
    return { version: null, settings: DEFAULT_SETTINGS };
  }
}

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
export const getSettings = cache(() => orDefaults(readSettings));

/**
 * The same for the public pages (home, Tienda, designers, cart), from a cache
 * in production so visits don't query the database: each query keeps Neon
 * awake, and billed, for 5 minutes. Saving in Ajustes clears it; checkout
 * reads the database (`getSettingsStrict`). Previews and local development
 * always read it, since tests change staging's settings with plain SQL.
 *
 * Only what those pages may show in the browser (`publicSettingsOf`).
 */
export const getPublicSettings = cache(
  async (): Promise<{ settings: PublicSettings }> => {
    const { settings } = await orDefaults(
      process.env.VERCEL_ENV === "production"
        ? async () => currentFrom(await cachedNewestRow())
        : readSettings,
    );
    return {
      settings: publicSettingsOf(settings, { showCosts: showInternalCosts() }),
    };
  },
);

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
