import { describe, expect, it } from "vitest";
import {
  matchesPaidLine,
  paidCartLineIds,
  stableStringify,
  type PaidLine,
} from "./match";

const config = {
  productId: "rollo-4x6",
  options: { color: "blanco", core: 1 },
  tags: ["a", "b"],
};

const paid: PaidLine = {
  cartLineId: "line-1",
  kind: "catalog",
  config,
  quantity: 2,
};

const item = { id: "line-1", kind: "catalog", config, quantity: 2 };

describe("stableStringify", () => {
  it("sorts object keys recursively", () => {
    expect(
      stableStringify({ b: 1, a: { d: [1, { z: 1, y: 2 }], c: null } }),
    ).toBe('{"a":{"c":null,"d":[1,{"y":2,"z":1}]},"b":1}');
  });

  it("keeps array order", () => {
    expect(stableStringify([2, 1])).not.toBe(stableStringify([1, 2]));
  });

  it("drops undefined properties like JSON does", () => {
    expect(stableStringify({ a: 1, b: undefined })).toBe('{"a":1}');
  });
});

describe("matchesPaidLine", () => {
  it("matches the same line", () => {
    expect(matchesPaidLine(paid, item)).toBe(true);
  });

  it("ignores key order in the config (jsonb may reorder keys)", () => {
    const reordered = {
      tags: ["a", "b"],
      options: { core: 1, color: "blanco" },
      productId: "rollo-4x6",
    };
    expect(matchesPaidLine(paid, { ...item, config: reordered })).toBe(true);
  });

  it("doesn't match a changed quantity", () => {
    expect(matchesPaidLine(paid, { ...item, quantity: 3 })).toBe(false);
  });

  it("doesn't match a changed config", () => {
    const edited = { ...config, options: { color: "negro", core: 1 } };
    expect(matchesPaidLine(paid, { ...item, config: edited })).toBe(false);
  });

  it("doesn't match a different id", () => {
    expect(matchesPaidLine(paid, { ...item, id: "line-2" })).toBe(false);
  });

  it("doesn't match a different kind", () => {
    expect(matchesPaidLine(paid, { ...item, kind: "digital-label" })).toBe(
      false,
    );
  });
});

describe("paidCartLineIds", () => {
  it("returns the ids of the items that match a paid line", () => {
    const paidLines: PaidLine[] = [
      paid,
      { cartLineId: "line-2", kind: "catalog", config: { x: 1 }, quantity: 1 },
      { cartLineId: "line-3", kind: "catalog", config: { x: 2 }, quantity: 5 },
    ];
    const items = [
      item,
      { id: "line-2", kind: "catalog", config: { x: 1 }, quantity: 4 },
      { id: "line-3", kind: "catalog", config: { x: 2 }, quantity: 5 },
      { id: "line-4", kind: "catalog", config: { x: 3 }, quantity: 1 },
    ];
    expect(paidCartLineIds(paidLines, items)).toEqual(["line-1", "line-3"]);
  });

  it("returns nothing when there are no paid lines", () => {
    expect(paidCartLineIds([], [item])).toEqual([]);
  });
});
