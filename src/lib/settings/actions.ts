"use server";

import { getStaff, isOwner } from "@/lib/admin/staff";
import { validateSettings } from "./schema";
import { getSettingsVersion, insertSettingsVersion } from "./server";

export type SaveSettingsResult =
  | { ok: true; version: number }
  | {
      ok: false;
      error: "forbidden" | "stale" | "invalid" | "server";
      errors?: Record<string, string>;
    };

export async function saveSettings(
  input: unknown,
  baseVersion: number | null,
): Promise<SaveSettingsResult> {
  const staff = await getStaff();
  if (!staff || !isOwner(staff)) return { ok: false, error: "forbidden" };
  const valid = validateSettings(input);
  if (!valid.ok) return { ok: false, error: "invalid", errors: valid.errors };
  try {
    const saved = await insertSettingsVersion({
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
  try {
    const target = await getSettingsVersion(versionId);
    if (!target) return { ok: false, error: "invalid" };
    const saved = await insertSettingsVersion({
      settings: target,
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
