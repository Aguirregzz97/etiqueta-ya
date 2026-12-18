import { describe, expect, it } from "vitest";
import { PRODUCTS, variantPriceMxn } from "@/lib/catalog/products";
import { LAMINATES, MATERIALS, SHAPES } from "@/lib/configurator/options";
import { quoteOrder } from "@/lib/configurator/pricing";
import { MAX_THUMBNAIL_CHARS } from "@/lib/cart/types";
import {
  describeItem,
  isSameLine,
  parseItem,
  parseItems,
  parseNewItem,
  priceItem,
} from "./index";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";

const sheet = {
  kind: "catalog",
  config: {
    slug: "hojas-laser",
    variantId: PRODUCTS[0].variants[0].id,
    packSheets: 100,
  },
} as const;

const labelConfig = {
  material: "bopp-white",
  laminate: "matte",
  shape: "rounded",
  widthIn: 3,
  heightIn: 2,
  unit: "in",
  labels: 1008,
  design: {
    pathname: "designs/logo-cafe-AbC123.pdf",
    fileName: "logo-café.pdf",
    format: "pdf",
    sizeBytes: 12345,
  },
} as const;
const label = { kind: "digital-label", config: labelConfig } as const;

const item = (over: Record<string, unknown> = {}) => ({
  id: "a1",
  quantity: 1,
  addedAt: "2026-12-02T00:00:00.000Z",
  ...sheet,
  ...over,
});

it("keeps a stored line's quantity and refuses new custom jobs above one", () => {
  // Saved before the one-per-line cap: kept as is, so paid-line matching
  // (exact quantity and config) still recognizes it.
  const stored = parseItem(item({ ...label, quantity: 3 }));
  expect(stored?.quantity).toBe(3);
  expect(stored?.config).toEqual(labelConfig);
  expect(parseItem(item({ quantity: 3 }))?.quantity).toBe(3);
  // New lines: one per custom job, refused (not cut down) above it.
  const fresh = (quantity: number) =>
    parseNewItem({
      kind: "laser-label",
      config: {
        formatId: "30",
        print: "bw",
        fit: "contain",
        labels: 300,
        design: {
          designFileId: "0b6f7c1e-0000-4000-8000-0000000000ff",
          fileName: "logo.pdf",
          format: "pdf",
        },
      },
      quantity,
    });
  expect(fresh(1)).not.toBeNull();
  expect(fresh(3)).toBeNull();
});

it("needs the pack size on a new blank-sheet line", () => {
  const add = (config: Record<string, unknown>) =>
    parseNewItem({ kind: "catalog", config, quantity: 1 });
  expect(add({ slug: "hojas-laser", variantId: "30" })).toBeNull();
  expect(
    add({ slug: "hojas-laser", variantId: "30", packSheets: 100 }),
  ).not.toBeNull();
  expect(add({ slug: "rollos-termicos", variantId: "4x6" })).not.toBeNull();
  // Only blank sheets carry a pack size, so other products share one line.
  expect(
    add({ slug: "rollos-termicos", variantId: "4x6", packSheets: 5 }),
  ).toBeNull();
});

describe("catalog kind", () => {
  it("accepts every product variant we sell", () => {
    for (const product of PRODUCTS.filter((p) => !p.soldElsewhere)) {
      for (const variant of product.variants) {
        expect(
          parseNewItem({
            kind: "catalog",
            config: {
              slug: product.slug,
              variantId: variant.id,
              ...(variant.laserFormatId ? { packSheets: 100 } : {}),
            },
            quantity: 1,
          }),
        ).not.toBeNull();
      }
    }
  });

  it("refuses DinLabel (bought on dinlabel.com), and an old line can only be removed", () => {
    const config = { slug: "software", variantId: "licencia" };
    expect(parseNewItem({ kind: "catalog", config, quantity: 1 })).toBeNull();
    const stored = parseItem(item({ kind: "catalog", config }));
    expect(stored).not.toBeNull();
    expect(
      priceItem(stored!, { mxnPerUsd: 20, settings: DEFAULT_SETTINGS }),
    ).toBeNull();
    expect(describeItem(stored!)).toMatchObject({
      title: "DinLabel",
      details: ["Se compra en dinlabel.com"],
      unavailable: true,
    });
  });

  it("rejects unknown products and variants", () => {
    expect(
      parseNewItem({
        kind: "catalog",
        config: { slug: "nope", variantId: "x" },
        quantity: 1,
      }),
    ).toBeNull();
    expect(
      parseNewItem({
        kind: "catalog",
        config: { slug: "hojas-laser", variantId: "nope" },
        quantity: 1,
      }),
    ).toBeNull();
  });

  it("keeps stored lines for removed products, unpriced and unavailable", () => {
    for (const config of [
      { slug: "hojas-laser", variantId: "999" },
      { slug: "producto-retirado", variantId: "x" },
    ]) {
      const stored = parseItem(item({ kind: "catalog", config }));
      expect(stored).not.toBeNull();
      expect(
        priceItem(stored!, { mxnPerUsd: 20, settings: DEFAULT_SETTINGS }),
      ).toBeNull();
      expect(describeItem(stored!)).toMatchObject({
        title: "Producto no disponible",
        unavailable: true,
      });
    }
  });

  it("describes the product, variant and selling unit with a link", () => {
    const product = PRODUCTS[0];
    const variant = product.variants[0];
    expect(describeItem(sheet)).toEqual({
      title: product.name,
      image: {
        kind: "catalog",
        slug: product.slug,
        variantId: variant.id,
      },
      details: [variant.label, "Paquete de 100 hojas"],
      href: `/${product.slug}?${product.variantParam}=${variant.id}`,
    });
  });

  it("prices sheets live from USD and leaves unpriced products null", () => {
    expect(
      priceItem(sheet, { mxnPerUsd: 20, settings: DEFAULT_SETTINGS }),
    ).toBe(
      variantPriceMxn(PRODUCTS[0].variants[0], 20, DEFAULT_SETTINGS.tienda),
    );
    expect(
      priceItem(sheet, { mxnPerUsd: 20, settings: DEFAULT_SETTINGS }),
    ).toBeGreaterThan(0);
    expect(
      priceItem(
        {
          kind: "catalog",
          config: { slug: "rollos-termicos", variantId: "4x6" },
        },
        { mxnPerUsd: 20, settings: DEFAULT_SETTINGS },
      ),
    ).toBeNull();
  });

  it("makes a blank-sheet line from another pack size unavailable", () => {
    const ctx = { mxnPerUsd: 20, settings: DEFAULT_SETTINGS };
    const legacy = {
      kind: "catalog",
      config: { slug: "hojas-laser", variantId: "30" },
    } as const;
    expect(priceItem(legacy, ctx)).toBeNull();
    expect(describeItem(legacy, DEFAULT_SETTINGS)).toMatchObject({
      unavailable: true,
      details: [
        "30 por hoja",
        "Paquete de 250 hojas",
        "Este paquete ya no está disponible",
      ],
    });
    const settings = structuredClone(DEFAULT_SETTINGS);
    settings.tienda.hojasLaser.packSheets = 250;
    expect(priceItem(legacy, { mxnPerUsd: 20, settings })).toBeGreaterThan(0);
    expect(priceItem(sheet, { mxnPerUsd: 20, settings })).toBeNull();
  });

  it("shares a line only for the same variant", () => {
    expect(isSameLine(sheet, sheet)).toBe(true);
    const other = {
      kind: "catalog",
      config: { slug: "hojas-laser", variantId: PRODUCTS[0].variants[1].id },
    } as const;
    expect(isSameLine(sheet, other)).toBe(false);
    expect(isSameLine(sheet, label)).toBe(false);
  });
});

describe("digital-label kind", () => {
  it("accepts every material, laminate and shape", () => {
    for (const m of MATERIALS)
      for (const l of LAMINATES)
        for (const s of SHAPES)
          expect(
            parseNewItem({
              kind: "digital-label",
              config: {
                ...labelConfig,
                design: {
                  designFileId: "6f1c1b2e-6a0d-4d7e-9a43-0b8f0c3f8a11",
                  fileName: "a.pdf",
                  format: "pdf",
                },
                material: m.id,
                laminate: l.id,
                shape: s.id,
              },
              quantity: 1,
            }),
          ).not.toBeNull();
  });

  it("rejects designs outside designs/ or with unknown formats", () => {
    const bad = (design: Record<string, unknown>) =>
      parseItem(
        item({
          kind: "digital-label",
          config: {
            ...labelConfig,
            design: { ...labelConfig.design, ...design },
          },
        }),
      );
    expect(bad({ pathname: "other/x.pdf" })).toBeNull();
    expect(bad({ pathname: "designs/../x.pdf" })).toBeNull();
    expect(bad({ pathname: "designs/sub/x.pdf" })).toBeNull();
    expect(bad({ format: "exe" })).toBeNull();
    expect(bad({ sizeBytes: 51 * 1024 * 1024 })).toBeNull();
  });

  it("rejects sizes and counts outside the configurator's limits", () => {
    const bad = (over: Record<string, unknown>) =>
      parseNewItem({
        kind: "digital-label",
        config: { ...labelConfig, ...over },
        quantity: 1,
      });
    expect(bad({ widthIn: 0.1 })).toBeNull();
    expect(bad({ labels: 0 })).toBeNull();
    expect(bad({ labels: 1.5 })).toBeNull();
  });

  it("prices with the configurator's quote", () => {
    expect(
      priceItem(label, { mxnPerUsd: 20, settings: DEFAULT_SETTINGS }),
    ).toBe(quoteOrder(labelConfig, 20, DEFAULT_SETTINGS.digital).total);
  });

  it("describes options, size, count and file", () => {
    const d = describeItem(label);
    expect(d.title).toBe("Etiquetas para productos");
    // No link until saved designs can reopen the file (no blank configurator).
    expect(d.href).toBeUndefined();
    expect(d.details.join(" | ")).toContain("1,008 etiquetas");
    expect(d.details.join(" | ")).toContain("logo-café.pdf");
  });

  describe("thumbnail", () => {
    const withThumb = (thumbnail: unknown) =>
      parseItem(
        item({
          kind: "digital-label",
          config: {
            ...labelConfig,
            design: { ...labelConfig.design, thumbnail },
          },
        }),
      );
    it("accepts a small image data URL and a missing thumbnail", () => {
      expect(withThumb("data:image/webp;base64,AAAA")).not.toBeNull();
      expect(withThumb("data:image/png;base64,iVBOR+/=")).not.toBeNull();
      expect(withThumb(undefined)).not.toBeNull();
    });
    it("rejects non-images, oversized data and javascript: URLs", () => {
      expect(withThumb("data:text/html;base64,AAAA")).toBeNull();
      expect(withThumb("javascript:alert(1)")).toBeNull();
      expect(withThumb("https://example.com/a.png")).toBeNull();
      const prefix = "data:image/webp;base64,";
      expect(
        withThumb(prefix + "A".repeat(MAX_THUMBNAIL_CHARS - prefix.length)),
      ).not.toBeNull();
      expect(
        withThumb(prefix + "A".repeat(MAX_THUMBNAIL_CHARS - prefix.length + 1)),
      ).toBeNull();
    });
  });

  it("describes the line image: thumbnail when present, else the shape", () => {
    expect(describeItem(label).image).toEqual({
      kind: "label-shape",
      shape: "rounded",
      widthIn: 3,
      heightIn: 2,
      badge: "PDF",
    });
    const src = "data:image/webp;base64,AAAA";
    expect(
      describeItem({
        kind: "digital-label",
        config: {
          ...labelConfig,
          design: { ...labelConfig.design, thumbnail: src },
        },
      }).image,
    ).toEqual({ kind: "thumbnail", src });
  });

  it("never shares a line", () => {
    expect(isSameLine(label, label)).toBe(false);
  });
});

describe("parseItem / parseItems", () => {
  it("keeps valid items and drops invalid ones", () => {
    expect(parseItem(item())).toEqual(item());
    expect(parseItem(item({ kind: "unknown" }))).toBeNull();
    expect(parseItem(item({ quantity: 0 }))).toBeNull();
    expect(parseItem(item({ quantity: 1000 }))).toBeNull();
    expect(parseItem(item({ config: { slug: "x" } }))).toBeNull();
    expect(
      parseItems([item(), "junk", item({ id: "a2" })]).map((i) => i.id),
    ).toEqual(["a1", "a2"]);
    expect(parseItems("junk")).toEqual([]);
  });

  it("keeps at most 50 lines", () => {
    const many = Array.from({ length: 60 }, (_, i) => item({ id: `i${i}` }));
    expect(parseItems(many)).toHaveLength(50);
  });

  it("strips unknown config fields", () => {
    const parsed = parseItem(
      item({ config: { ...sheet.config, priceMxn: 1 } }),
    );
    expect(parsed?.config).toEqual(sheet.config);
  });
});

const fileRef = {
  designFileId: "6f1c1b2e-6a0d-4d7e-9a43-0b8f0c3f8a11",
  fileName: "logo.pdf",
  format: "pdf",
} as const;
const newLabel = {
  kind: "digital-label",
  config: { ...labelConfig, design: fileRef },
} as const;

describe("digital-label with a design file", () => {
  it("accepts the new shape and strips extras", () => {
    const parsed = parseNewItem({
      ...newLabel,
      config: { ...newLabel.config, design: { ...fileRef, thumbnail: "x" } },
      quantity: 1,
    });
    expect(parsed?.config).toEqual(newLabel.config);
  });
  it("rejects a non-UUID design file id", () => {
    expect(
      parseNewItem({
        ...newLabel,
        config: {
          ...newLabel.config,
          design: { ...fileRef, designFileId: "x" },
        },
        quantity: 1,
      }),
    ).toBeNull();
  });
  it("draws the label around the stored artwork and is editable", () => {
    const d = describeItem(newLabel);
    expect(d.editable).toBe(true);
    expect(d.image).toEqual({
      kind: "label-art",
      designFileId: fileRef.designFileId,
      shape: labelConfig.shape,
      material: labelConfig.material,
      widthIn: labelConfig.widthIn,
      heightIn: labelConfig.heightIn,
      badge: "PDF",
    });
  });
  it("legacy items are not editable", () => {
    expect(describeItem(label).editable).toBeFalsy();
  });
});

describe("legacy designs", () => {
  const legacyItem = (design: Record<string, unknown>) =>
    item({
      kind: "digital-label",
      config: { ...labelConfig, design: { ...labelConfig.design, ...design } },
    });
  it("parseNewItem rejects a legacy-shape digital-label", () => {
    expect(
      parseNewItem({ kind: "digital-label", config: labelConfig, quantity: 1 }),
    ).toBeNull();
  });
  it("parseItem still accepts a real legacy item", () => {
    expect(parseItem(legacyItem({}))).not.toBeNull();
  });
  it("parseItem rejects a legacy item pointing at a design_file pathname", () => {
    expect(
      parseItem(
        legacyItem({ pathname: `designs/${fileRef.designFileId}.pdf` }),
      ),
    ).toBeNull();
  });
});
