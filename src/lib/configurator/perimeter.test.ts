import { describe, expect, it } from "vitest";
import { perimeterIn } from "./perimeter";

describe("perimeterIn", () => {
  it("measures rectangles", () => {
    expect(perimeterIn("rectangle", 3, 2)).toBe(10);
  });

  it("subtracts the corners and adds the arcs for rounded labels", () => {
    expect(perimeterIn("rounded", 3, 2)).toBeCloseTo(
      10 - 8 * 0.125 + 2 * Math.PI * 0.125,
      12,
    );
  });

  it("measures circles by diameter", () => {
    expect(perimeterIn("circle", 2, 2)).toBeCloseTo(2 * Math.PI, 12);
  });

  it("uses Ramanujan's approximation for ovals", () => {
    expect(perimeterIn("oval", 4, 2)).toBeCloseTo(9.688421, 5);
    expect(perimeterIn("oval", 2, 2)).toBeCloseTo(
      perimeterIn("circle", 2, 2),
      10,
    );
  });
});
