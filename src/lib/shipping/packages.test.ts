import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "@/lib/configurator/options";
import { quoteOrder } from "@/lib/configurator/pricing";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import { lineLoad, parcelsFor, type ShipLine } from "./packages";

const settings = DEFAULT_SETTINGS;
const w = settings.envio.weights;

const catalog = (
  slug: string,
  quantity = 1,
  packSheets?: number,
): ShipLine => ({
  kind: "catalog",
  config: { slug, variantId: "x", packSheets },
  quantity,
});
const digital: ShipLine = {
  kind: "digital-label",
  config: { ...DEFAULT_CONFIG, labels: 500 },
  quantity: 1,
};
const laser: ShipLine = {
  kind: "laser-label",
  config: { formatId: "30", print: "bw", fit: "contain", labels: 1500 },
  quantity: 1,
};

describe("lineLoad", () => {
  it("weighs digital labels by planillas, in the tabloid box", () => {
    const sheets = quoteOrder(
      { ...DEFAULT_CONFIG, labels: 500 },
      1,
      settings.digital,
    ).sheets;
    expect(lineLoad(digital, settings)).toEqual({
      grams: sheets * w.planillaG,
      needs: "tabloid",
    });
  });

  it("weighs laser labels by letter sheets", () => {
    expect(lineLoad(laser, settings)).toEqual({
      grams: 50 * w.letterSheetG,
      needs: "small",
    });
  });

  it("weighs catalog products per unit; software ships nothing", () => {
    expect(lineLoad(catalog("hojas-laser", 2, 100), settings)).toEqual({
      grams: 2 * 100 * w.letterSheetG,
      needs: "small",
    });
    expect(lineLoad(catalog("impresoras"), settings)?.needs).toBe("large");
    expect(lineLoad(catalog("rollos-termicos", 3), settings)).toEqual({
      grams: 3 * w.rollG,
      needs: "tabloid",
    });
    expect(lineLoad(catalog("software"), settings)).toBeNull();
  });
});

describe("parcelsFor", () => {
  it("is empty when nothing ships", () => {
    expect(parcelsFor([catalog("software")], settings)).toEqual([]);
  });

  it("uses the smallest box that fits the products and the weight", () => {
    const [box] = parcelsFor([laser], settings);
    expect(box).toMatchObject({ box: "small", weightKg: 0.6 });
    // A digital line needs at least the tabloid box.
    expect(parcelsFor([laser, digital], settings)[0].box).toBe("tabloid");
    // Too heavy for the small box: the next one up.
    expect(parcelsFor([catalog("hojas-laser", 1, 100)], settings)[0].box).toBe(
      "tabloid",
    );
  });

  it("splits into even large boxes past the large box's limit", () => {
    const parcels = parcelsFor([catalog("impresoras", 8)], settings);
    // 8 × 2.5 kg = 20 kg; 15 kg per large box → 2 boxes of 10 kg.
    expect(parcels).toHaveLength(2);
    expect(parcels.every((p) => p.box === "large" && p.weightKg === 10)).toBe(
      true,
    );
  });

  it("rounds the weight up to 0.1 kg, at least 0.1", () => {
    const one: ShipLine = { ...catalog("ribbons"), quantity: 1 };
    expect(
      parcelsFor([one], {
        ...settings,
        envio: { ...settings.envio, weights: { ...w, ribbonG: 1 } },
      })[0].weightKg,
    ).toBe(0.1);
    expect(
      parcelsFor([one], {
        ...settings,
        envio: { ...settings.envio, weights: { ...w, ribbonG: 201 } },
      })[0].weightKg,
    ).toBe(0.3);
  });
});
