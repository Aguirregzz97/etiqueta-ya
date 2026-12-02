import { describe, expect, it } from "vitest";
import {
  COLORS_FOR,
  CONTAINER_COLORS,
  CONTAINER_SHAPES,
  DEFAULT_CONTAINER,
  JAR_LID_SURFACE,
  withShape,
} from "./containers";

describe("containers", () => {
  it("offers bottle, jar and box", () => {
    expect(CONTAINER_SHAPES.map((s) => s.id)).toEqual(["bottle", "jar", "box"]);
  });

  it("offers glass and plastic colours for bottles and jars, cardboard for boxes", () => {
    expect(COLORS_FOR.bottle).toEqual(["amber", "clear", "white", "black"]);
    expect(COLORS_FOR.jar).toEqual(COLORS_FOR.bottle);
    expect(COLORS_FOR.box).toEqual(["kraft", "white", "black"]);
  });

  it("defaults to the amber bottle", () => {
    expect(DEFAULT_CONTAINER).toEqual({ shape: "bottle", color: "amber" });
    expect(COLORS_FOR.bottle).toContain(DEFAULT_CONTAINER.color);
  });

  it("keeps the colour when the new shape offers it", () => {
    expect(withShape({ shape: "bottle", color: "black" }, "box")).toEqual({
      shape: "box",
      color: "black",
    });
  });

  it("falls back to the shape's first colour otherwise", () => {
    expect(withShape({ shape: "bottle", color: "amber" }, "box")).toEqual({
      shape: "box",
      color: "kraft",
    });
    expect(withShape({ shape: "box", color: "kraft" }, "jar")).toEqual({
      shape: "jar",
      color: "amber",
    });
  });

  it("only glass colours let light through", () => {
    for (const [id, { surface }] of Object.entries(CONTAINER_COLORS)) {
      const glass = id === "amber" || id === "clear";
      expect(surface.transmission > 0).toBe(glass);
    }
    expect(JAR_LID_SURFACE.transmission).toBe(0);
  });
});
