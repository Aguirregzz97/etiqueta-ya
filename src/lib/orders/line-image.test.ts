import { describe, expect, it } from "vitest";
import { lineImage } from "./line-image";

const designFileId = "6f1c2b8e-3a4d-4e5f-9a6b-7c8d9e0f1a2b";
const laser = {
  formatId: "30",
  print: "bw",
  fit: "contain",
  labels: 300,
  design: { designFileId, fileName: "logo.png", format: "png" },
};

describe("lineImage", () => {
  it("gives nothing without a config, for an unknown kind or a bad config", () => {
    expect(lineImage("laser-label", undefined, true)).toBeNull();
    expect(lineImage("mystery", laser, true)).toBeNull();
    expect(lineImage("laser-label", { formatId: "30" }, true)).toBeNull();
  });

  it("shows the artwork to whoever may see the design", () => {
    expect(lineImage("laser-label", laser, true)).toMatchObject({
      kind: "label-art",
      designFileId,
    });
  });

  it("shows only the label's shape to anyone else", () => {
    const image = lineImage("laser-label", laser, false);
    expect(image).toEqual({
      kind: "label-shape",
      shape: "rounded",
      widthIn: 2.625,
      heightIn: 1,
      badge: "PNG",
    });
    expect(JSON.stringify(image)).not.toContain(designFileId);
  });

  it("passes catalog pictures through", () => {
    const config = { slug: "hojas-laser", variantId: "30" };
    for (const canSeeDesign of [true, false]) {
      expect(lineImage("catalog", config, canSeeDesign)).toEqual({
        kind: "catalog",
        ...config,
      });
    }
  });
});
