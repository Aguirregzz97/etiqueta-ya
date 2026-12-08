import { describe, expect, it } from "vitest";
import {
  checkFile,
  effectiveDpi,
  isLowResolution,
  minPixelsFor,
} from "./check-file";
import type { DesignAsset } from "./types";

const MB = 1024 * 1024;

describe("checkFile", () => {
  it("detects formats by extension, case-insensitively", () => {
    expect(checkFile("logo.PDF", 1)).toEqual({ ok: true, format: "pdf" });
    expect(checkFile("foto.jpeg", 1)).toEqual({ ok: true, format: "jpg" });
    expect(checkFile("diseño.cdr", 1)).toEqual({ ok: true, format: "cdr" });
    expect(checkFile("arte.ai", 1)).toEqual({ ok: true, format: "ai" });
  });

  it("rejects unsupported or missing extensions", () => {
    expect(checkFile("carta.docx", 1)).toEqual({
      ok: false,
      error: "unsupported",
    });
    expect(checkFile("sinextension", 1)).toEqual({
      ok: false,
      error: "unsupported",
    });
    expect(checkFile("raro.constructor", 1)).toEqual({
      ok: false,
      error: "unsupported",
    });
  });

  it("enforces the 50 MB limit", () => {
    expect(checkFile("a.png", 50 * MB)).toEqual({ ok: true, format: "png" });
    expect(checkFile("a.png", 50 * MB + 1)).toEqual({
      ok: false,
      error: "too-large",
    });
  });
});

describe("resolution", () => {
  const png = (widthPx: number, heightPx = widthPx): DesignAsset => ({
    kind: "image",
    fileName: "a.png",
    format: "png",
    src: "blob:x",
    widthPx,
    heightPx,
  });

  it("computes effective DPI against the art box, using the tighter side", () => {
    expect(effectiveDpi(600, 600, 3, 3, 0)).toBe(200);
    expect(effectiveDpi(600, 150, 3, 2, 0)).toBe(75);
    expect(effectiveDpi(600, 600, 3, 3, 0.25)).toBe(240);
  });

  it("flags raster images below 150 DPI only", () => {
    expect(isLowResolution(png(300), 3, 3, 0)).toBe(true);
    expect(isLowResolution(png(600), 3, 3, 0)).toBe(false);
    expect(isLowResolution(png(450), 3, 3, 0.25)).toBe(false);
    expect(isLowResolution(png(10), 3, 3, 0)).toBe(true);
    expect(isLowResolution({ ...png(10), format: "svg" }, 3, 3, 0)).toBe(false);
    expect(isLowResolution(null, 3, 3, 0)).toBe(false);
    expect(
      isLowResolution(
        {
          kind: "placeholder",
          fileName: "a.cdr",
          format: "cdr",
          reason: "cdr",
        },
        3,
        3,
        0,
      ),
    ).toBe(false);
  });

  it("flags a cropped aspect ratio: 600x150 px on 3x2 is 75 DPI", () => {
    const wide = png(600, 150);
    expect(isLowResolution(wide, 3, 2, 0)).toBe(true);
  });
});

describe("minPixelsFor", () => {
  const image = (w: number, h: number) =>
    ({
      kind: "image",
      fileName: "a.png",
      format: "png",
      src: "blob:x",
      widthPx: w,
      heightPx: h,
    }) as const;

  it("is the label's artwork area at 150 dpi for an image of its shape", () => {
    expect(minPixelsFor(image(850, 1100), 8.5, 11, 0)).toEqual({
      widthPx: 1275,
      heightPx: 1650,
    });
    // A margin shrinks the area the image has to cover.
    expect(minPixelsFor(image(250, 150), 3, 2, 0.25)).toEqual({
      widthPx: 375,
      heightPx: 225,
    });
  });

  it("follows the image's own shape and the fit", () => {
    // A square image on a letter sheet: filling it ("cover") needs more
    // pixels than showing it whole ("contain").
    expect(minPixelsFor(image(100, 100), 8.5, 11, 0, "cover")).toEqual({
      widthPx: 1650,
      heightPx: 1650,
    });
    expect(minPixelsFor(image(100, 100), 8.5, 11, 0, "contain")).toEqual({
      widthPx: 1275,
      heightPx: 1275,
    });
  });

  it("is exactly where the warning stops", () => {
    for (const fit of ["cover", "contain"] as const) {
      const { widthPx, heightPx } = minPixelsFor(
        image(100, 100),
        8.5,
        11,
        0,
        fit,
      );
      expect(isLowResolution(image(widthPx, heightPx), 8.5, 11, 0, fit)).toBe(
        false,
      );
      expect(
        isLowResolution(image(widthPx - 2, heightPx - 2), 8.5, 11, 0, fit),
      ).toBe(true);
    }
  });

  it("lets a contained 1275 × 1275 image print a letter sheet", () => {
    expect(isLowResolution(image(1275, 1275), 8.5, 11, 0, "contain")).toBe(
      false,
    );
    expect(isLowResolution(image(1275, 1275), 8.5, 11, 0, "cover")).toBe(true);
  });
});
