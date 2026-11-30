import { describe, expect, it } from "vitest";
import type { DesignAsset } from "@/lib/design-file/types";
import { configuratorReducer, initialState } from "./state";

const image = (
  extra: Partial<Extract<DesignAsset, { kind: "image" }>> = {},
): DesignAsset => ({
  kind: "image",
  fileName: "a.png",
  format: "png",
  src: "blob:x",
  widthPx: 1000,
  heightPx: 500,
  ...extra,
});

describe("configuratorReducer", () => {
  it("sets height equal to width when switching to circle", () => {
    const s = configuratorReducer(initialState, {
      type: "setShape",
      shape: "circle",
    });
    expect(s.config.widthIn).toBe(3);
    expect(s.config.heightIn).toBe(3);
  });

  it("keeps circles square when the height changes", () => {
    const circle = configuratorReducer(initialState, {
      type: "setShape",
      shape: "circle",
    });
    const s = configuratorReducer(circle, { type: "setHeight", heightIn: 5 });
    expect(s.config).toMatchObject({ widthIn: 5, heightIn: 5 });
  });

  it("clamps sizes", () => {
    const s = configuratorReducer(initialState, {
      type: "setWidth",
      widthIn: 20,
    });
    expect(s.config.widthIn).toBe(12);
  });

  it("uses a PDF's physical size", () => {
    const s = configuratorReducer(initialState, {
      type: "assetLoaded",
      asset: image({ format: "pdf", physicalSizeIn: { width: 4, height: 6 } }),
    });
    expect(s.config).toMatchObject({ widthIn: 4, heightIn: 6 });
  });

  it("keeps width and follows the image's aspect ratio otherwise", () => {
    const s = configuratorReducer(initialState, {
      type: "assetLoaded",
      asset: image(),
    });
    expect(s.config).toMatchObject({ widthIn: 3, heightIn: 1.5 });
  });

  it("keeps the size for placeholders and clears errors", () => {
    const rejected = configuratorReducer(initialState, {
      type: "fileRejected",
      error: "too-large",
    });
    const s = configuratorReducer(rejected, {
      type: "assetLoaded",
      asset: {
        kind: "placeholder",
        fileName: "a.cdr",
        format: "cdr",
        reason: "cdr",
      },
    });
    expect(s.config).toMatchObject({ widthIn: 3, heightIn: 2 });
    expect(s.fileError).toBeNull();
    expect(s.loadingFile).toBe(false);
  });

  it("does not change stored inches when the unit changes", () => {
    const s = configuratorReducer(initialState, {
      type: "setUnit",
      unit: "cm",
    });
    expect(s.config).toMatchObject({ unit: "cm", widthIn: 3, heightIn: 2 });
  });

  it("tracks loading and rejection", () => {
    const loading = configuratorReducer(initialState, { type: "fileLoading" });
    expect(loading.loadingFile).toBe(true);
    const rejected = configuratorReducer(loading, {
      type: "fileRejected",
      error: "unsupported",
    });
    expect(rejected).toMatchObject({
      loadingFile: false,
      fileError: "unsupported",
    });
  });
});
