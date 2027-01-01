import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "./schema";

const getStaff = vi.fn();
const isOwner = vi.fn();
const insertSettingsVersion = vi.fn();
const getSettingsVersion = vi.fn();
const getSettingsStrict = vi.fn();
const updateTag = vi.fn();
const after = vi.fn();

vi.mock("next/cache", () => ({ updateTag: (t: string) => updateTag(t) }));
vi.mock("next/server", () => ({ after: (f: unknown) => after(f) }));
vi.mock("@/lib/admin/staff", () => ({
  getStaff: () => getStaff(),
  isOwner: (s: unknown) => isOwner(s),
}));
vi.mock("./server", () => ({
  insertSettingsVersion: (a: unknown) => insertSettingsVersion(a),
  getSettingsVersion: (id: number, base?: unknown) =>
    getSettingsVersion(id, base),
  getSettingsStrict: () => getSettingsStrict(),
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
  getSettingsStrict.mockResolvedValue({
    version: 5,
    settings: DEFAULT_SETTINGS,
  });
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

describe("the public pages' cached settings", () => {
  it("are cleared by every save and restore, also stale or failed ones", async () => {
    const attempts = [
      () => insertSettingsVersion.mockResolvedValue({ ok: true, id: 7 }),
      () =>
        insertSettingsVersion.mockResolvedValue({ ok: false, error: "stale" }),
      // The answer was lost, but the save may have committed.
      () => insertSettingsVersion.mockRejectedValue(new Error("lost")),
    ];
    for (const prepare of attempts) {
      prepare();
      updateTag.mockClear();
      await saveSettings(DEFAULT_SETTINGS, 3);
      expect(updateTag.mock.calls).toEqual([["settings"]]);
      await restoreSettings(2, 5);
      expect(updateTag).toHaveBeenCalledTimes(2);
    }
  });
  it("are cleared again later, for a visit that read the old ones", async () => {
    vi.useFakeTimers();
    try {
      await saveSettings(DEFAULT_SETTINGS, 3);
      expect(after).toHaveBeenCalledTimes(1);
      const later = after.mock.calls[0][0]();
      expect(updateTag).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(10_000);
      await later;
      expect(updateTag.mock.calls).toEqual([["settings"], ["settings"]]);
    } finally {
      vi.useRealTimers();
    }
  });
  it("stay when nothing was tried", async () => {
    await saveSettings({ nope: true }, null);
    isOwner.mockReturnValue(false);
    await saveSettings(DEFAULT_SETTINGS, 3);
    expect(updateTag).not.toHaveBeenCalled();
    expect(after).not.toHaveBeenCalled();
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
  it("keeps today's notify list instead of the old version's", async () => {
    getSettingsVersion.mockResolvedValue({
      found: true,
      settings: {
        ...DEFAULT_SETTINGS,
        laser: { ...DEFAULT_SETTINGS.laser, utilidad: 0.05 },
        avisos: { notifyEmails: [] },
      },
    });
    getSettingsStrict.mockResolvedValue({
      version: 5,
      settings: { ...DEFAULT_SETTINGS, avisos: { notifyEmails: ["a@x.com"] } },
    });
    await restoreSettings(2, 5);
    const saved = insertSettingsVersion.mock.calls[0][0].settings;
    expect(saved.laser.utilidad).toBe(0.05);
    expect(saved.avisos.notifyEmails).toEqual(["a@x.com"]);
  });
  it("reads the old version over today's settings", async () => {
    const today = {
      ...DEFAULT_SETTINGS,
      laser: { ...DEFAULT_SETTINGS.laser, minSheets: 30 },
    };
    getSettingsStrict.mockResolvedValue({ version: 5, settings: today });
    await restoreSettings(2, 5);
    expect(getSettingsVersion).toHaveBeenCalledWith(2, today);
  });
  it("fails as server when today's settings can't be read", async () => {
    getSettingsStrict.mockRejectedValue(new Error("db down"));
    expect(await restoreSettings(2, 5)).toEqual({
      ok: false,
      error: "server",
    });
    expect(insertSettingsVersion).not.toHaveBeenCalled();
  });
});
