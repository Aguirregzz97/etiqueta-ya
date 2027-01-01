"use server";

import { updateTag } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { getStaff, isOwner } from "@/lib/admin/staff";
import { SETTINGS_TAG } from "./cache-tag";
import { validateSettings } from "./schema";
import {
  getSettingsStrict,
  getSettingsVersion,
  insertSettingsVersion,
} from "./server";

const baseVersionSchema = z.number().int().positive().nullable();
const versionIdSchema = z.number().int().positive();

export type SaveSettingsResult =
  | { ok: true; version: number }
  | {
      ok: false;
      error: "forbidden" | "stale" | "invalid" | "unrestorable" | "server";
      errors?: Record<string, string>;
    };

/** Longer than a page takes to read the settings and store them. */
const CLEAR_AGAIN_MS = 10_000;

/**
 * Saves, then clears the public pages' cached settings whatever the result:
 * an error can hide a save that did commit (the retry then says "stale").
 * Cleared again a little later, since a visit that read the old version just
 * before the save may store it just after the first clear.
 */
async function insertAndClear(
  args: Parameters<typeof insertSettingsVersion>[0],
) {
  try {
    return await insertSettingsVersion(args);
  } finally {
    updateTag(SETTINGS_TAG);
    after(async () => {
      await new Promise((resolve) => setTimeout(resolve, CLEAR_AGAIN_MS));
      updateTag(SETTINGS_TAG);
    });
  }
}

export async function saveSettings(
  input: unknown,
  baseVersion: number | null,
): Promise<SaveSettingsResult> {
  const staff = await getStaff();
  if (!staff || !isOwner(staff)) return { ok: false, error: "forbidden" };
  if (!baseVersionSchema.safeParse(baseVersion).success) {
    return { ok: false, error: "invalid" };
  }
  const valid = validateSettings(input);
  if (!valid.ok) return { ok: false, error: "invalid", errors: valid.errors };
  try {
    const saved = await insertAndClear({
      settings: valid.settings,
      baseVersion,
      userId: staff.userId,
    });
    return saved.ok ? { ok: true, version: saved.id } : saved;
  } catch (error) {
    console.error("settings: save failed:", error);
    return { ok: false, error: "server" };
  }
}

export async function restoreSettings(
  versionId: number,
  baseVersion: number | null,
): Promise<SaveSettingsResult> {
  const staff = await getStaff();
  if (!staff || !isOwner(staff)) return { ok: false, error: "forbidden" };
  if (
    !versionIdSchema.safeParse(versionId).success ||
    !baseVersionSchema.safeParse(baseVersion).success
  ) {
    return { ok: false, error: "invalid" };
  }
  try {
    const { settings: current } = await getSettingsStrict();
    // Fields the old version lacks (it predates them) keep today's values.
    const target = await getSettingsVersion(versionId, current);
    if (!target.found) return { ok: false, error: "invalid" };
    // Never restore the defaults in place of a version today's rules reject.
    if (!target.settings) return { ok: false, error: "unrestorable" };
    // Restore brings back prices and layouts; who gets the new-order email
    // stays as it is now (old versions may have no list at all).
    const saved = await insertAndClear({
      settings: { ...target.settings, avisos: current.avisos },
      baseVersion,
      userId: staff.userId,
      restoredFrom: versionId,
    });
    return saved.ok ? { ok: true, version: saved.id } : saved;
  } catch (error) {
    console.error("settings: restore failed:", error);
    return { ok: false, error: "server" };
  }
}
