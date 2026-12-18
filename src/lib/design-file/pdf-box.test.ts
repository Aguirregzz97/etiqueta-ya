import { describe, expect, it } from "vitest";
import { designRect, visibleCrop } from "./pdf-box";

// The Black Seed export: a 9 pt bleed around a 524.41 × 184.25 pt label.
const crop = { x: -9, y: -9, width: 542.41, height: 202.25 };
const trim = { x: 0, y: 0, width: 524.41, height: 184.25 };

describe("designRect", () => {
  it("uses the TrimBox for new uploads", () => {
    expect(designRect(crop, trim, "trim")).toEqual(trim);
  });

  it("keeps the crop box for older uploads", () => {
    expect(designRect(crop, trim, "crop")).toBe(crop);
  });

  it("keeps the crop box when there is no TrimBox or it is the page", () => {
    expect(designRect(crop, null, "trim")).toBe(crop);
    expect(designRect(crop, { ...crop }, "trim")).toBe(crop);
    expect(
      designRect(
        crop,
        { ...crop, x: crop.x + 0.2, width: crop.width - 0.4 },
        "trim",
      ),
    ).toBe(crop);
  });

  it("clips a TrimBox that pokes out of the page", () => {
    expect(
      designRect(crop, { x: -20, y: 0, width: 544.41, height: 184.25 }, "trim"),
    ).toEqual({ x: -9, y: 0, width: 533.41, height: 184.25 });
  });

  it("reads a TrimBox written with its corners swapped", () => {
    expect(
      designRect(
        crop,
        { x: 524.41, y: 184.25, width: -524.41, height: -184.25 },
        "trim",
      ),
    ).toEqual(trim);
  });

  it("ignores an implausibly small TrimBox", () => {
    expect(
      designRect(crop, { x: 0, y: 0, width: 100, height: 184.25 }, "trim"),
    ).toBe(crop);
    expect(
      designRect(
        { x: 0, y: 0, width: 12, height: 12 },
        { x: 2, y: 2, width: 8, height: 8 },
        "trim",
      ),
    ).toEqual({ x: 0, y: 0, width: 12, height: 12 });
  });
});

describe("visibleCrop", () => {
  const media = { x: 0, y: 0, width: 100, height: 50 };

  it("clips the crop box to the media box", () => {
    expect(
      visibleCrop({ x: -10, y: 10, width: 200, height: 20 }, media),
    ).toEqual({ x: 0, y: 10, width: 100, height: 20 });
  });

  it("falls back to the media box when they don't overlap", () => {
    expect(visibleCrop({ x: 200, y: 0, width: 10, height: 10 }, media)).toEqual(
      media,
    );
  });

  it("reads a crop box written with its corners swapped, like pdf.js", () => {
    // [60 40 10 10] in the file: pdf-lib reports a negative size.
    expect(
      visibleCrop({ x: 60, y: 40, width: -50, height: -30 }, media),
    ).toEqual({ x: 10, y: 10, width: 50, height: 30 });
  });
});
