import { describe, expect, it } from "vitest";
import { PRODUCTS } from "@/lib/catalog/products";
import { parseStoredCart } from "./storage";

const valid = {
  id: "a",
  kind: "catalog",
  config: { slug: "hojas-laser", variantId: PRODUCTS[0].variants[0].id },
  quantity: 2,
  addedAt: "2026-12-02T00:00:00.000Z",
};

describe("parseStoredCart", () => {
  it("reads a stored list", () => {
    expect(parseStoredCart(JSON.stringify([valid]))).toEqual([valid]);
  });
  it("treats missing or malformed values as empty", () => {
    expect(parseStoredCart(null)).toEqual([]);
    expect(parseStoredCart("{not json")).toEqual([]);
    expect(parseStoredCart(JSON.stringify({ items: [] }))).toEqual([]);
  });
  it("drops unknown kinds and invalid configs", () => {
    const raw = JSON.stringify([
      valid,
      { ...valid, id: "b", kind: "x" },
      { ...valid, id: "c", config: {} },
    ]);
    expect(parseStoredCart(raw).map((i) => i.id)).toEqual(["a"]);
  });
});
