import { describe, expect, it } from "vitest";
import { shapePath } from "./shape-path";

describe("shapePath", () => {
  it("draws rectangles as plain boxes", () => {
    expect(shapePath("rectangle", 3, 2)).toBe("M0 0H3V2H0Z");
    expect(shapePath("rectangle", 3, 2, 1, 1)).toBe("M1 1H4V3H1Z");
  });

  it("rounds corners with the fixed radius", () => {
    expect(shapePath("rounded", 3, 2)).toContain("A0.125 0.125");
  });

  it("draws ovals and circles as two arcs", () => {
    const d = shapePath("oval", 4, 2);
    expect(d.startsWith("M0 1")).toBe(true);
    expect(d).toContain("A2 1");
  });

  it("accepts a custom corner radius for rounded labels", () => {
    expect(shapePath("rounded", 3, 2, 0, 0, 0.05)).toContain("A0.05 0.05");
  });
});
