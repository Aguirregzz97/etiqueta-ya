import { describe, expect, it } from "vitest";
import { getProduct, variantPriceParts } from "@/lib/catalog/products";
import { LASER_FORMAT_IDS } from "@/lib/laser/formats";
import { quoteLaserLabels } from "@/lib/laser/pricing";
import { publicSettingsOf, type PublicSettings } from "./public";
import { DEFAULT_SETTINGS, type Settings } from "./schema";

function settingsWith(utilidad: number, comision: number): Settings {
  const s = structuredClone(DEFAULT_SETTINGS);
  Object.assign(s.laser, { utilidad, comision });
  Object.assign(s.tienda.hojasLaser, { utilidad, comision });
  s.avisos.notifyEmails = ["pedidos@example.com"];
  s.envio.origin.phone = "8100000000";
  return s;
}

const RATES = [
  [0, 0],
  [0, 0.08],
  [0.34, 0.08],
  [0.333, 0.071],
  [0.9, 0.05],
] as const;
const FX = [16.4321, 17.5, 18.9137, 19.75, 21.0403];

describe("publicSettingsOf", () => {
  it("has only the sections the public pages use", () => {
    const shown = publicSettingsOf(settingsWith(0.34, 0.08));
    expect(Object.keys(shown).sort()).toEqual(["digital", "laser", "tienda"]);
    const sent = JSON.stringify(shown);
    expect(sent).not.toContain("pedidos@example.com");
    expect(sent).not.toContain("8100000000");
  });

  it("hides the laser and blank-sheet costs, utilidad and comisión", () => {
    const real = settingsWith(0.34, 0.08);
    const { laser, tienda } = publicSettingsOf(real);
    for (const rates of [laser, tienda.hojasLaser]) {
      expect(rates).toMatchObject({ utilidad: 0, comision: 0 });
    }
    // 0.39 and 0.55 ÷ 0.58, without the decimals that give them away.
    expect(laser.bw.sheetUsd).toBe(0.6724);
    expect(laser.color.sheetUsd).toBe(0.9483);
    expect(tienda.hojasLaser.sheetUsd).toBe(0.6724);
    // What isn't a cost stays, and the real settings aren't touched.
    expect(laser.formats).toEqual(real.laser.formats);
    expect(tienda.hojasLaser.packSheets).toBe(100);
    expect(real).toEqual(settingsWith(0.34, 0.08));
  });

  it("gives the same laser label prices as the real settings", () => {
    for (const [utilidad, comision] of RATES) {
      const real = settingsWith(utilidad, comision);
      const shown = publicSettingsOf(real);
      for (const fx of FX)
        for (const print of ["bw", "color"] as const)
          for (const formatId of LASER_FORMAT_IDS)
            for (const labels of [1, 300, 2500, 33_333]) {
              const input = { formatId, print, labels };
              expect(quoteLaserLabels(input, fx, shown.laser)).toEqual(
                quoteLaserLabels(input, fx, real.laser),
              );
            }
    }
  });

  it("gives the same blank-sheet prices as the real settings", () => {
    const variant = getProduct("hojas-laser").variants[0];
    for (const [utilidad, comision] of RATES)
      for (const packSheets of [1, 25, 100, 137, 250])
        for (const fx of FX) {
          const real = settingsWith(utilidad, comision);
          real.tienda.hojasLaser.packSheets = packSheets;
          const price = variantPriceParts(variant, fx, real.tienda);
          expect(price).not.toBeNull();
          expect(
            variantPriceParts(variant, fx, publicSettingsOf(real).tienda),
          ).toEqual(price);
        }
  });

  it("is a type that refuses the whole settings", () => {
    // @ts-expect-error -- `avisos`, `envio` and `facturacion` stay private.
    const whole: PublicSettings = DEFAULT_SETTINGS;
    expect(whole).toBe(DEFAULT_SETTINGS);
  });

  it("keeps the real costs for the local cost breakdown", () => {
    const real = settingsWith(0.34, 0.08);
    const shown = publicSettingsOf(real, { showCosts: true });
    expect(shown.laser).toEqual(real.laser);
    expect(shown.tienda).toEqual(real.tienda);
    expect(shown).not.toHaveProperty("avisos");
  });
});
