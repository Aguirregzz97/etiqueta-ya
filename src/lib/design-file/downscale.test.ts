import { describe, expect, it } from "vitest";
import { PREVIEW_LEVELS, previewLevel } from "./downscale";

describe("previewLevel", () => {
  it("picks the smallest copy that is big enough", () => {
    expect(previewLevel(40)).toBe(64);
    expect(previewLevel(64)).toBe(64);
    expect(previewLevel(65)).toBe(128);
    expect(previewLevel(700)).toBe(1024);
  });
  it("uses the original past the largest copy", () => {
    expect(previewLevel(PREVIEW_LEVELS.at(-1)! + 1)).toBeNull();
  });
  it("makes nothing before the size is measured", () => {
    expect(previewLevel(0)).toBeNull();
    expect(previewLevel(Number.NaN)).toBeNull();
  });
});
