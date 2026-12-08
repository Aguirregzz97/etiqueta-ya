import { describe, expect, it } from "vitest";
import { SHOP_GROUPS, allShopSlugs } from "./groups";
import { PRODUCT_SLUGS } from "./products";

describe("SHOP_GROUPS", () => {
  it("lists every product, each once under Todo", () => {
    expect([...allShopSlugs()].sort()).toEqual([...PRODUCT_SLUGS].sort());
  });
  it("puts DinLabel under both printers", () => {
    for (const group of SHOP_GROUPS) {
      expect(group.slugs).toContain("software");
    }
  });
  it("explains each printer in plain words", () => {
    expect(SHOP_GROUPS.map((g) => [g.id, g.title])).toEqual([
      ["laser", "Con tu impresora de casa u oficina"],
      ["termica", "Con una impresora de etiquetas"],
    ]);
    expect(SHOP_GROUPS[0].hint).toContain("láser y de tinta");
  });
  it("has unique category ids and no repeats inside a group", () => {
    const ids = SHOP_GROUPS.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const group of SHOP_GROUPS) {
      expect(new Set(group.slugs).size).toBe(group.slugs.length);
    }
  });
});
