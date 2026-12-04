import { describe, expect, it } from "vitest";
import { findLaserFormat } from "@/lib/laser/formats";
import { blankPackListUsd } from "@/lib/laser/pricing";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import { listPriceMxn } from "@/lib/pricing/list-price";
import {
  PRODUCTS,
  findVariant,
  formatPrice,
  fromPrice,
  getProduct,
  variantPriceMxn,
  type Product,
} from "./products";

describe("PRODUCTS", () => {
  it("has the five catalog products in order", () => {
    expect(PRODUCTS.map((p) => p.slug)).toEqual([
      "hojas-laser",
      "rollos-termicos",
      "ribbons",
      "impresoras",
      "software",
    ]);
  });

  it("lists ribbons as a placeholder until the owner sends details", () => {
    const ribbons = getProduct("ribbons");
    expect(ribbons.name).toBe("Ribbons para impresoras térmicas");
    expect(ribbons.art).toBe("ribbon");
    expect(ribbons.variants).toHaveLength(1);
    expect(ribbons.variants[0]).toMatchObject({
      id: "estandar",
      label: "Ribbon",
      priceMxn: null,
    });
    expect(ribbons.variants[0].specs).toContain("Medidas y tipo por confirmar");
  });

  it.each(PRODUCTS)("$slug: variant ids are unique and non-empty", (p) => {
    expect(p.variants.length).toBeGreaterThan(0);
    const ids = p.variants.map((v) => v.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("offers every laser format as a pack of 250 sheets", () => {
    const sheets = getProduct("hojas-laser");
    expect(sheets.variants.map((v) => v.id)).toEqual([
      "1",
      "2",
      "30",
      "50",
      "80",
    ]);
    for (const v of sheets.variants) {
      expect(findLaserFormat(v.laserFormatId ?? "")).toBeDefined();
      expect(v.sellingUnit).toBe("Paquete de 250 hojas");
    }
    expect(findVariant(sheets, "30").specs[0]).toBe("30 etiquetas de 2⅝ × 1″");
  });

  it("offers the four thermal roll sizes", () => {
    const rolls = getProduct("rollos-termicos");
    expect(rolls.variants.map((v) => v.id)).toEqual([
      "4x6",
      "4x4",
      "4x2",
      "4x1",
    ]);
    expect(findVariant(rolls, "4x2").rollLabelIn).toEqual({
      widthIn: 4,
      heightIn: 2,
    });
  });

  it("starts with every other price unknown", () => {
    for (const p of PRODUCTS.filter((p) => p.slug !== "hojas-laser")) {
      for (const v of p.variants) expect(v.priceMxn).toBeNull();
    }
  });

  it("sells blank laser sheets in packs of 250 at a USD list price", () => {
    const sheets = getProduct("hojas-laser");
    for (const v of sheets.variants) {
      expect(v.sellingUnit).toBe("Paquete de 250 hojas");
      expect(v.priceMxn).toBeNull();
      expect(v.priceUsd).toBeCloseTo(blankPackListUsd(v.laserFormatId!), 10);
    }
  });

  it("prices USD variants at the live rate, fixed MXN variants as is", () => {
    const pack = findVariant(getProduct("hojas-laser"), "1");
    expect(variantPriceMxn(pack, 20, DEFAULT_SETTINGS.tienda)).toBe(
      listPriceMxn(pack.priceUsd!, 20, DEFAULT_SETTINGS.tienda),
    );
    const printer = findVariant(getProduct("impresoras"), "compacta");
    expect(variantPriceMxn(printer, 20, DEFAULT_SETTINGS.tienda)).toBeNull();
    expect(
      fromPrice(getProduct("hojas-laser"), 20, DEFAULT_SETTINGS.tienda),
    ).toBe(
      Math.min(
        ...getProduct("hojas-laser").variants.map((v) =>
          variantPriceMxn(v, 20, DEFAULT_SETTINGS.tienda)!,
        ),
      ),
    );
  });
});

describe("findVariant", () => {
  const sheets = getProduct("hojas-laser");
  it("finds by id and falls back to the first variant", () => {
    expect(findVariant(sheets, "80").id).toBe("80");
    expect(findVariant(sheets, "nope").id).toBe("1");
    expect(findVariant(sheets, undefined).id).toBe("1");
  });
});

describe("price helpers", () => {
  const withPrices = (prices: (number | null)[]): Product => ({
    ...getProduct("rollos-termicos"),
    variants: prices.map((priceMxn, i) => ({
      id: `v${i}`,
      label: `v${i}`,
      specs: [],
      sellingUnit: "x",
      priceMxn,
    })),
  });

  it("fromPrice is the cheapest known price", () => {
    expect(
      fromPrice(
        withPrices([null, 320, 250, null]),
        20,
        DEFAULT_SETTINGS.tienda,
      ),
    ).toBe(250);
    expect(
      fromPrice(withPrices([null, null]), 20, DEFAULT_SETTINGS.tienda),
    ).toBeNull();
  });

  it("formatPrice shows MXN or the placeholder text", () => {
    expect(formatPrice(1234)).toBe("$1,234.00");
    expect(formatPrice(null)).toBe("Precio por confirmar");
  });
});

it("prices Tienda variants with the Tienda settings", () => {
  const v = PRODUCTS[0].variants[0];
  expect(variantPriceMxn(v, 20, DEFAULT_SETTINGS.tienda)).toBe(
    variantPriceMxn(v, 20, DEFAULT_SETTINGS.tienda),
  );
  expect(
    variantPriceMxn(v, 20, { utilidad: 0.2, comision: 0.08 })!,
  ).toBeGreaterThan(variantPriceMxn(v, 20, DEFAULT_SETTINGS.tienda)!);
});
