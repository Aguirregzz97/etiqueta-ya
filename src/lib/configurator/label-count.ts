import { MAX_LABELS } from "./options";

/**
 * Parses a label count typed by a customer: digits with optional es-MX
 * thousands separators (commas or spaces). Returns null for decimals,
 * non-numeric text, zero, or anything above MAX_LABELS.
 */
export function parseLabelCount(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d{1,3}(?:[, ]\d{3})+$|^\d+$/.test(trimmed)) return null;
  const n = Number.parseInt(trimmed.replace(/[, ]/g, ""), 10);
  return n > 0 && n <= MAX_LABELS ? n : null;
}
