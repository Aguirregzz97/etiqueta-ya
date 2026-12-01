import { describe, expect, it } from "vitest";
import { checkFile, effectiveDpi, isLowResolution } from "./check-file";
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
