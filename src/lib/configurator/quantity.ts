/** Quick-pick quantities in sheets (after the minimum), shown as label counts. */
export const PRESET_SHEETS: readonly number[] = [50, 100, 200];

export function minLabels(perSheet: number, minSheets: number): number {
  return minSheets * perSheet;
}

/** The minimum, then the presets above it. */
export function labelPresets(perSheet: number, minSheets: number): number[] {
  if (perSheet <= 0) return [];
  const sheets = [minSheets, ...PRESET_SHEETS.filter((n) => n > minSheets)];
  return sheets.map((n) => n * perSheet);
}

/** What the order is for: the customer's request, raised to the minimum. */
export function effectiveLabels(
  requested: number,
  perSheet: number,
  minSheets: number,
): number {
  return Math.max(requested, minLabels(perSheet, minSheets));
}
