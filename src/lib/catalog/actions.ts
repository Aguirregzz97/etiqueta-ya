"use server";

import { getSettings } from "@/lib/settings/server";

/**
 * Today's blank laser sheet pack size, so a product page opened before the
 * owner changed it can refuse to add an outdated pack.
 */
export async function currentLaserPackSheets(): Promise<number> {
  const { settings } = await getSettings();
  return settings.tienda.hojasLaser.packSheets;
}
