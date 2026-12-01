import { MIN_SHEETS } from "./pricing-config";

/** Quick-pick quantities in sheets, shown as label counts for the current size. */
export const PRESET_SHEETS: readonly number[] = [MIN_SHEETS, 50, 100, 200];

export function minLabels(perSheet: number): number {
  return MIN_SHEETS * perSheet;
}

export function labelPresets(perSheet: number): number[] {
  return perSheet > 0 ? PRESET_SHEETS.map((sheets) => sheets * perSheet) : [];
}

/** What the order is for: the customer's request, raised to the minimum. */
export function effectiveLabels(requested: number, perSheet: number): number {
  return Math.max(requested, minLabels(perSheet));
}
