import { describe, expect, it } from "vitest";
import type { DesignAsset } from "@/lib/design-file/types";
import {
  configuratorReducer,
  designSizeFor,
  designSizeTarget,
  initialState,
} from "./state";
import { fromUnit } from "./units";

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
  it("restore sets config and asset exactly, without refitting the size", () => {
    const asset = {
      kind: "image",
      fileName: "a.png",
      format: "png",
      src: "blob:x",
      widthPx: 100,
      heightPx: 400,
    } as const;
    const config = {
      ...initialState.config,
      widthIn: 3,
      heightIn: 2,
      shape: "oval" as const,
    };
    const next = configuratorReducer(
      { ...initialState, fileError: "too-large", loadingFile: true },
      { type: "restore", config, asset },
    );
    expect(next.config).toEqual(config);
    expect(next.asset).toBe(asset);
    expect(next.fileError).toBeNull();
    expect(next.loadingFile).toBe(false);
  });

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

  it("clamps sizes to the printable area", () => {
    const s = configuratorReducer(initialState, {
      type: "setWidth",
      widthIn: 20,
    });
    expect(s.config).toMatchObject({ widthIn: 15.8937, heightIn: 2 });
  });

  it("keeps circles square and within the sheet's short side", () => {
    const circle = configuratorReducer(initialState, {
      type: "setShape",
      shape: "circle",
    });
    const s = configuratorReducer(circle, { type: "setWidth", widthIn: 12 });
    expect(s.config).toMatchObject({ widthIn: 9.89763, heightIn: 9.89763 });
  });

  it("sets the laminate", () => {
    const s = configuratorReducer(initialState, {
      type: "setLaminate",
      laminate: "matte",
    });
    expect(s.config.laminate).toBe("matte");
  });

  it("sets a whole label count and ignores invalid counts", () => {
    const s = configuratorReducer(initialState, {
      type: "setLabels",
      labels: 1234.6,
    });
    expect(s.config.labels).toBe(1235);
    for (const labels of [0, -5, Number.NaN]) {
      expect(configuratorReducer(s, { type: "setLabels", labels })).toBe(s);
    }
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

  it("scales an oversized PDF down keeping its aspect ratio", () => {
    const s = configuratorReducer(initialState, {
      type: "assetLoaded",
      asset: image({
        format: "pdf",
        physicalSizeIn: { width: 20, height: 10 },
      }),
    });
    expect(s.config.widthIn).toBeCloseTo(15.8937, 4);
    expect(s.config.heightIn).toBeCloseTo(7.94685, 5);
  });

  it("scales a thin image up so the short side reaches the minimum", () => {
    const s = configuratorReducer(initialState, {
      type: "assetLoaded",
      asset: image({ widthPx: 2000, heightPx: 100 }),
    });
    expect(s.config.widthIn).toBeCloseTo(10, 9);
    expect(s.config.heightIn).toBeCloseTo(0.5, 9);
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

  it("sets a margin preset", () => {
    const s = configuratorReducer(initialState, {
      type: "setMargin",
      marginIn: 0.125,
    });
    expect(s.config.marginIn).toBe(0.125);
  });

  it("lowers the margin when the label becomes too small for it", () => {
    const wide = configuratorReducer(initialState, {
      type: "setMargin",
      marginIn: 0.25,
    });
    const s = configuratorReducer(wide, {
      type: "setSize",
      widthIn: 0.6,
      heightIn: 3,
    });
    expect(s.config.marginIn).toBe(0.125);
  });

  it("re-fits the margin when switching to a circle", () => {
    const thin = configuratorReducer(
      configuratorReducer(initialState, {
        type: "setSize",
        widthIn: 3,
        heightIn: 0.6,
      }),
      { type: "setMargin", marginIn: 0.25 },
    );
    const s = configuratorReducer(thin, { type: "setShape", shape: "circle" });
    expect(s.config.marginIn).toBeLessThanOrEqual(0.125);
  });

  it("lowers the margin when a loaded file's size is too small for it", () => {
    const quarter = configuratorReducer(initialState, {
      type: "setMargin",
      marginIn: 0.25,
    });
    const s = configuratorReducer(quarter, {
      type: "assetLoaded",
      asset: image({
        format: "pdf",
        physicalSizeIn: { width: 0.6, height: 3 },
      }),
    });
    expect(s.config.marginIn).toBe(0.125);
  });

  it("keeps a 1/4 margin at the boundary for a size entered in cm", () => {
    const quarter = configuratorReducer(initialState, {
      type: "setMargin",
      marginIn: 0.25,
    });
    const s = configuratorReducer(quarter, {
      type: "setSize",
      widthIn: fromUnit(1.905, "cm"),
      heightIn: 3,
    });
    expect(s.config.marginIn).toBe(0.25);
  });
});

describe("design size", () => {
  it("remembers the size fitted to the artwork and restores it", () => {
    const loaded = configuratorReducer(initialState, {
      type: "assetLoaded",
      asset: image({ physicalSizeIn: { width: 3, height: 2 } }),
    });
    expect(loaded.designSizeIn).toEqual({ widthIn: 3, heightIn: 2 });
    const changed = configuratorReducer(loaded, {
      type: "setWidth",
      widthIn: 5,
    });
    expect(designSizeTarget(changed)).toEqual({ widthIn: 3, heightIn: 2 });
    const reset = configuratorReducer(changed, { type: "resetToDesignSize" });
    expect(reset.config).toMatchObject({ widthIn: 3, heightIn: 2 });
  });

  it("uses the pixel proportion when the file has no physical size", () => {
    expect(designSizeFor(image({ widthPx: 1000, heightPx: 500 }), 3)).toEqual({
      widthIn: 3,
      heightIn: 1.5,
    });
  });

  it("knows the design size when a cart line is restored", () => {
    const restored = configuratorReducer(initialState, {
      type: "restore",
      config: { ...initialState.config, widthIn: 4, heightIn: 4 },
      asset: image({ physicalSizeIn: { width: 3, height: 2 } }),
    });
    expect(restored.config).toMatchObject({ widthIn: 4, heightIn: 4 });
    expect(restored.designSizeIn).toEqual({ widthIn: 3, heightIn: 2 });
  });

  it("offers no size for a file without one (an SVG with no width)", () => {
    const loaded = configuratorReducer(initialState, {
      type: "assetLoaded",
      asset: image({ sizeUnknown: true, widthPx: 300, heightPx: 300 }),
    });
    expect(loaded.designSizeIn).toBeNull();
    expect(designSizeTarget(loaded)).toBeNull();
  });

  it("has nothing to restore without a design", () => {
    expect(designSizeTarget(initialState)).toBeNull();
    expect(
      configuratorReducer(initialState, { type: "resetToDesignSize" }),
    ).toBe(initialState);
  });
});
