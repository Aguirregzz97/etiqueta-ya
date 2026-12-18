import { describe, expect, it } from "vitest";
import { findLaserFormat } from "@/lib/laser/formats";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import { listPriceMxn } from "@/lib/pricing/list-price";
import {
  PRODUCTS,
  averyHighlight,
  findVariant,
  formatPrice,
  fromPrice,
  getProduct,
  laserFormatsHighlight,
  sellingUnitOf,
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
    expect(ribbons.name).toBe("Ribbons para impresora de etiquetas");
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

  it("offers every laser format as a pack of sheets", () => {
    const sheets = getProduct("hojas-laser");
    expect(sheets.variants.map((v) => v.id)).toEqual([
      "1",
      "2",
      "30",
      "50",
      "80",
      "84",
    ]);
    for (const v of sheets.variants) {
      expect(findLaserFormat(v.laserFormatId ?? "")).toBeDefined();
      expect(sellingUnitOf(v, DEFAULT_SETTINGS.tienda)).toBe(
        "Paquete de 100 hojas",
      );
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

  it("prices blank laser sheets per sheet from the Tienda settings", () => {
    const tienda = DEFAULT_SETTINGS.tienda;
    const sheets = getProduct("hojas-laser");
    const prices = sheets.variants.map((v) => variantPriceMxn(v, 20, tienda));
    expect(new Set(prices).size).toBe(1);
    expect(prices[0]).toBe(listPriceMxn(0.39 * 100, 20, tienda.hojasLaser));
    const bigger = {
      hojasLaser: { ...tienda.hojasLaser, packSheets: 250 },
    };
    expect(sellingUnitOf(sheets.variants[0], bigger)).toBe(
      "Paquete de 250 hojas",
    );
    expect(variantPriceMxn(sheets.variants[0], 20, bigger)).toBe(
      listPriceMxn(0.39 * 250, 20, tienda.hojasLaser),
    );
    const roll = findVariant(getProduct("rollos-termicos"), "4x6");
    expect(sellingUnitOf(roll, tienda)).toBe(roll.sellingUnit);
  });

  it("prices USD variants at the live rate, fixed MXN variants as is", () => {
    const pack = findVariant(getProduct("hojas-laser"), "1");
    expect(variantPriceMxn(pack, 20, DEFAULT_SETTINGS.tienda)).toBe(
      listPriceMxn(0.39 * 100, 20, DEFAULT_SETTINGS.tienda.hojasLaser),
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
    // Sold on its own site: no price here, even if a variant had one.
    expect(
      fromPrice(
        {
          ...withPrices([320]),
          soldElsewhere: { site: "dinlabel.com", href: "https://dinlabel.com" },
        },
        20,
        DEFAULT_SETTINGS.tienda,
      ),
    ).toBeNull();
  });

  it("formatPrice shows MXN or the placeholder text", () => {
    expect(formatPrice(1234)).toBe("$1,234.00");
    expect(formatPrice(null)).toBe("Precio por confirmar");
  });
});

it("prices the sheets with their own Tienda section", () => {
  const v = PRODUCTS[0].variants[0];
  expect(variantPriceMxn(v, 20, DEFAULT_SETTINGS.tienda)).toBe(
    variantPriceMxn(v, 20, DEFAULT_SETTINGS.tienda),
  );
  expect(
    variantPriceMxn(v, 20, {
      hojasLaser: { ...DEFAULT_SETTINGS.tienda.hojasLaser, utilidad: 0.2 },
    })!,
  ).toBeGreaterThan(variantPriceMxn(v, 20, DEFAULT_SETTINGS.tienda)!);
});

describe("hojas-laser highlights", () => {
  it("count the formats and their range from the format list", () => {
    expect(laserFormatsHighlight()).toBe(
      "Seis formatos, de 1 a 84 etiquetas por hoja",
    );
    expect(getProduct("hojas-laser").highlights).toContain(
      laserFormatsHighlight(),
    );
  });
  it("name the Avery equivalents that exist", () => {
    expect(averyHighlight()).toEqual(["Un formato equivalente a Avery 5160"]);
    expect(averyHighlight([])).toEqual([]);
  });
});
