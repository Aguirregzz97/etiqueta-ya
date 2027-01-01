// What the public pages get of the settings. Whatever a page passes to a
// client component is readable in the browser, so this lists what they use
// (never the whole `Settings`: it has the order emails, the sender's name,
// phone and address, and the SAT keys). Pure.
import { saleUsd } from "@/lib/pricing/list-price";
import type { ProfitRates, Settings } from "./schema";

/** The sections prices and descriptions come from (the whole Settings fit). */
export type PricingSettings = Pick<Settings, "digital" | "laser" | "tienda">;

/**
 * What a client component may take. The `never`s make passing the whole
 * Settings a type error: they'd all be readable in the browser.
 */
export type PublicSettings = PricingSettings & {
  avisos?: never;
  envio?: never;
  facturacion?: never;
};

/** Rates already inside the price: selling at "cost" gives the sale price. */
const INCLUDED: ProfitRates = { utilidad: 0, comision: 0 };

/**
 * The public sections, with sheet costs replaced by their sale prices and no
 * utilidad or comisión, so prices come out the same without showing either.
 * (`saleUsd` rounds them, so they don't give the cost away exactly.)
 * Not for `digital`: its costs are constants in the page's own code
 * (pricing-config.ts), and the live price needs its rates.
 *
 * `showCosts` keeps the real costs, for the local "Desglose de costos".
 */
export function publicSettingsOf(
  { digital, laser, tienda }: Settings,
  { showCosts = false }: { showCosts?: boolean } = {},
): PublicSettings {
  if (showCosts) return { digital, laser, tienda };
  const sold = <T extends { sheetUsd: number }>(
    sheet: T,
    rates: ProfitRates,
  ): T => ({ ...sheet, sheetUsd: saleUsd(sheet.sheetUsd, rates) });
  return {
    digital,
    laser: {
      ...laser,
      ...INCLUDED,
      bw: sold(laser.bw, laser),
      color: sold(laser.color, laser),
    },
    tienda: {
      hojasLaser: {
        ...sold(tienda.hojasLaser, tienda.hojasLaser),
        ...INCLUDED,
      },
    },
  };
}
