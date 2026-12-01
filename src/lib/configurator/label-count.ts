import { MAX_LABELS } from "./options";

export type LabelCountResult =
  { ok: true; value: number } | { ok: false; reason: "invalid" | "over-cap" };

/**
 * Parses a label count typed by a customer: digits with optional es-MX
 * thousands separators (commas or spaces). Decimals, text and zero are
 * invalid; counts above MAX_LABELS are flagged so the UI can ask the
 * customer to contact us.
 */
export function parseLabelCount(text: string): LabelCountResult {
  const trimmed = text.trim();
  if (!/^\d{1,3}(?:[, ]\d{3})+$|^\d+$/.test(trimmed)) {
    return { ok: false, reason: "invalid" };
  }
  const value = Number.parseInt(trimmed.replace(/[, ]/g, ""), 10);
  if (value <= 0) return { ok: false, reason: "invalid" };
  if (value > MAX_LABELS) return { ok: false, reason: "over-cap" };
  return { ok: true, value };
}
