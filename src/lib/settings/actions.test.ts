import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "./schema";

const getStaff = vi.fn();
const isOwner = vi.fn();
const insertSettingsVersion = vi.fn();
const getSettingsVersion = vi.fn();

vi.mock("@/lib/admin/staff", () => ({
  getStaff: () => getStaff(),
  isOwner: (s: unknown) => isOwner(s),
}));
vi.mock("./server", () => ({
  insertSettingsVersion: (a: unknown) => insertSettingsVersion(a),
  getSettingsVersion: (id: number) => getSettingsVersion(id),
}));

import { restoreSettings, saveSettings } from "./actions";

const owner = { userId: "u1", role: "owner" };

beforeEach(() => {
  vi.resetAllMocks();
  getStaff.mockResolvedValue(owner);
  isOwner.mockReturnValue(true);
  getSettingsVersion.mockResolvedValue({
    found: true,
    settings: DEFAULT_SETTINGS,
  });
  insertSettingsVersion.mockResolvedValue({ ok: true, id: 7 });
});

describe("saveSettings", () => {
  it("is forbidden for staff and for no session, without touching the DB", async () => {
    isOwner.mockReturnValue(false);
    expect(await saveSettings(DEFAULT_SETTINGS, null)).toEqual({
      ok: false,
      error: "forbidden",
    });
    getStaff.mockResolvedValue(null);
    expect(await saveSettings(DEFAULT_SETTINGS, null)).toEqual({
      ok: false,
      error: "forbidden",
    });
    expect(insertSettingsVersion).not.toHaveBeenCalled();
  });
  it("rejects a bad baseVersion or invalid settings", async () => {
    for (const bad of [0, -1, 1.5, Number.NaN, "3", undefined]) {
      const r = await saveSettings(DEFAULT_SETTINGS, bad as never);
      expect(r).toEqual({ ok: false, error: "invalid" });
    }
    const r = await saveSettings({ nope: true }, null);
    expect(r.ok === false && r.error).toBe("invalid");
    expect(insertSettingsVersion).not.toHaveBeenCalled();
  });
  it("saves and passes a stale result through", async () => {
    expect(await saveSettings(DEFAULT_SETTINGS, 3)).toEqual({
      ok: true,
      version: 7,
    });
    insertSettingsVersion.mockResolvedValue({ ok: false, error: "stale" });
    expect(await saveSettings(DEFAULT_SETTINGS, 3)).toEqual({
      ok: false,
      error: "stale",
    });
  });
});

describe("restoreSettings", () => {
  it("is forbidden for staff and for no session", async () => {
    isOwner.mockReturnValue(false);
    expect(await restoreSettings(2, null)).toEqual({
      ok: false,
      error: "forbidden",
    });
    getStaff.mockResolvedValue(null);
    expect(await restoreSettings(2, null)).toEqual({
      ok: false,
      error: "forbidden",
    });
    expect(insertSettingsVersion).not.toHaveBeenCalled();
    expect(getSettingsVersion).not.toHaveBeenCalled();
  });
  it("rejects bad ids and unknown versions", async () => {
    for (const bad of [0, -2, 1.2, Number.NaN, "2"]) {
      expect(await restoreSettings(bad as never, null)).toEqual({
        ok: false,
        error: "invalid",
      });
    }
    expect(await restoreSettings(2, 0)).toEqual({
      ok: false,
      error: "invalid",
    });
    getSettingsVersion.mockResolvedValue({ found: false });
    expect(await restoreSettings(2, null)).toEqual({
      ok: false,
      error: "invalid",
    });
    // A version today's rules reject is never swapped for the defaults.
    getSettingsVersion.mockResolvedValue({ found: true, settings: null });
    expect(await restoreSettings(2, null)).toEqual({
      ok: false,
      error: "unrestorable",
    });
    expect(insertSettingsVersion).not.toHaveBeenCalled();
  });
  it("restores, and passes stale through", async () => {
    expect(await restoreSettings(2, 5)).toEqual({ ok: true, version: 7 });
    expect(insertSettingsVersion).toHaveBeenCalledWith(
      expect.objectContaining({ baseVersion: 5, restoredFrom: 2 }),
    );
    insertSettingsVersion.mockResolvedValue({ ok: false, error: "stale" });
    expect(await restoreSettings(2, 5)).toEqual({ ok: false, error: "stale" });
  });
});
