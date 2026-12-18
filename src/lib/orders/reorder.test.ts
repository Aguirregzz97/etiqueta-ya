import { describe, expect, it } from "vitest";
import { pageItems, reorderHref } from "./reorder";

const orderId = "0b6f7c1e-0000-4000-8000-000000000001";

describe("reorderHref", () => {
  const label = {
    material: "bopp-white",
    laminate: "matte",
    shape: "rounded",
    widthIn: 3,
    heightIn: 2,
    unit: "in",
    labels: 1008,
    design: {
      designFileId: "0b6f7c1e-0000-4000-8000-0000000000ff",
      fileName: "logo.pdf",
      format: "pdf",
    },
  };

  it("reopens a custom label in the configurator", () => {
    expect(
      reorderHref(orderId, {
        kind: "digital-label",
        config: label,
        position: 2,
      }),
    ).toBe(`/etiquetas-para-productos?pedido=${orderId}&linea=2`);
  });

  it("can't reopen a label with an old-format or broken design", () => {
    const legacy = {
      ...label,
      design: {
        pathname: "designs/logo-AbC123.pdf",
        fileName: "logo.pdf",
        format: "pdf",
        sizeBytes: 10,
      },
    };
    for (const config of [legacy, {}]) {
      expect(
        reorderHref(orderId, { kind: "digital-label", config, position: 0 }),
      ).toBeNull();
    }
  });

  it("opens a catalog product on the same variant", () => {
    const href = reorderHref(orderId, {
      kind: "catalog",
      config: { slug: "impresoras", variantId: "compacta" },
      position: 0,
    });
    expect(href).toMatch(/^\/impresoras\?.+=compacta$/);
  });

  it("opens blank sheets bought in another pack size on today's pack", () => {
    for (const config of [
      { slug: "hojas-laser", variantId: "30" },
      { slug: "hojas-laser", variantId: "30", packSheets: 100 },
    ]) {
      expect(
        reorderHref(orderId, { kind: "catalog", config, position: 0 }),
      ).toBe("/hojas-laser?formato=30");
    }
  });

  it("has nowhere to go for unknown or retired products", () => {
    expect(
      reorderHref(orderId, { kind: "mystery", config: {}, position: 0 }),
    ).toBeNull();
    expect(
      reorderHref(orderId, {
        kind: "catalog",
        config: { slug: "impresoras", variantId: "gone" },
        position: 0,
      }),
    ).toBeNull();
    // Bought on dinlabel.com now.
    expect(
      reorderHref(orderId, {
        kind: "catalog",
        config: { slug: "software", variantId: "licencia" },
        position: 0,
      }),
    ).toBeNull();
  });

  it("reopens a laser label in the laser designer", () => {
    expect(
      reorderHref(orderId, {
        kind: "laser-label",
        config: {
          formatId: "30",
          print: "color",
          fit: "cover",
          labels: 1000,
          design: {
            designFileId: "0b6f7c1e-0000-4000-8000-0000000000ff",
            fileName: "a.pdf",
            format: "pdf",
          },
        },
        position: 1,
      }),
    ).toBe(`/etiquetas-en-hoja?pedido=${orderId}&linea=1`);
  });
});

describe("pageItems", () => {
  it("shows every page when there are few", () => {
    expect(pageItems(1, 3)).toEqual([1, 2, 3]);
    expect(pageItems(2, 4)).toEqual([1, 2, 3, 4]);
  });

  it("keeps the ends and the current page's neighbors, with gaps", () => {
    expect(pageItems(5, 12)).toEqual([1, "gap", 4, 5, 6, "gap", 12]);
    expect(pageItems(1, 12)).toEqual([1, 2, "gap", 12]);
    expect(pageItems(12, 12)).toEqual([1, "gap", 11, 12]);
    expect(pageItems(3, 12)).toEqual([1, 2, 3, 4, "gap", 12]);
  });

  it("shows a lone skipped page instead of a gap", () => {
    expect(pageItems(4, 12)).toEqual([1, 2, 3, 4, 5, "gap", 12]);
    expect(pageItems(9, 12)).toEqual([1, "gap", 8, 9, 10, 11, 12]);
  });
});
