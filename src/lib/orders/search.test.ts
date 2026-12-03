import { describe, expect, it } from "vitest";
import { parseOrderSearch } from "./search";

describe("parseOrderSearch", () => {
  it("reads order numbers with or without the EY prefix", () => {
    expect(parseOrderSearch("1042")).toEqual({ kind: "number", number: 1042 });
    expect(parseOrderSearch("EY-1042")).toEqual({
      kind: "number",
      number: 1042,
    });
    expect(parseOrderSearch(" ey1042 ")).toEqual({
      kind: "number",
      number: 1042,
    });
  });
  it("turns anything else into an escaped LIKE pattern", () => {
    expect(parseOrderSearch("ana")).toEqual({ kind: "text", pattern: "%ana%" });
    expect(parseOrderSearch("50%_off\\")).toEqual({
      kind: "text",
      pattern: "%50\\%\\_off\\\\%",
    });
  });
  it("ignores empty searches", () => {
    expect(parseOrderSearch(undefined)).toBeNull();
    expect(parseOrderSearch("   ")).toBeNull();
  });
});
