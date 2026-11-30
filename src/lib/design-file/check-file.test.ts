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
  const png = (widthPx: number): DesignAsset => ({
    kind: "image",
    fileName: "a.png",
    format: "png",
    src: "blob:x",
    widthPx,
    heightPx: widthPx,
  });

  it("computes effective DPI", () => {
    expect(effectiveDpi(600, 3)).toBe(200);
  });

  it("flags raster images below 150 DPI only", () => {
    expect(isLowResolution(png(300), 3)).toBe(true);
    expect(isLowResolution(png(600), 3)).toBe(false);
    expect(isLowResolution({ ...png(10), format: "svg" }, 3)).toBe(false);
    expect(isLowResolution(null, 3)).toBe(false);
    expect(
      isLowResolution(
        {
          kind: "placeholder",
          fileName: "a.cdr",
          format: "cdr",
          reason: "cdr",
        },
        3,
      ),
    ).toBe(false);
  });
});
