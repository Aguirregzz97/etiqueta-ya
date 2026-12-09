import { describe, expect, it } from "vitest";
import { parseUserFilter, parseUserPage } from "./user-filters";

describe("user filters", () => {
  it("reads the role tab, defaulting to everyone", () => {
    expect(parseUserFilter("personal")).toBe("personal");
    expect(parseUserFilter("clientes")).toBe("clientes");
    expect(parseUserFilter("admin")).toBe("todos");
    expect(parseUserFilter(undefined)).toBe("todos");
  });

  it("reads whole page numbers from 1, anything else is page 1", () => {
    expect(parseUserPage("3")).toBe(3);
    expect(parseUserPage("2.7")).toBe(2);
    for (const bad of ["0", "-4", "abc", "", "1e400", "Infinity", undefined])
      expect(parseUserPage(bad)).toBe(1);
    expect(parseUserPage("1e12")).toBe(100_000);
  });
});
