// Reading the customer's Constancia de Situación Fiscal (the SAT's PDF) to
// fill in the billing form: RFC, name (a person's name and surnames, or a
// company's razón social), the fiscal postal code and the régimenes. Works
// on the PDF's text; the customer still checks what it found. Pure.
import { RFC_PATTERN, TAX_SYSTEM_PATTERNS, type TaxSystem } from "./catalogs";

export interface ConstanciaData {
  rfc: string | null;
  legalName: string | null;
  zip: string | null;
  /** Every régimen listed (a person can have several). */
  taxSystems: TaxSystem[];
}

/**
 * The value after `label` on its line: up to a wide gap (the next column)
 * or the line's end. The text keeps the PDF's layout (see
 * `constancia-pdf.ts`): columns are separated by 2+ spaces.
 */
function after(text: string, label: RegExp): string | null {
  const m = new RegExp(
    `${label.source}\\s*:[ ]*([^\\n]*?)(?= {2,}|\\n|$)`,
    "i",
  ).exec(text);
  const value = m?.[1]?.trim();
  return value ? value : null;
}

export function parseConstancia(raw: string): ConstanciaData {
  const text = raw.replace(/\r/g, "").replace(/[\t\u00a0]/g, " ");

  const rfcMatch = /RFC\s*:\s*([A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3})/i.exec(text);
  const rfc =
    rfcMatch && RFC_PATTERN.test(rfcMatch[1].toUpperCase())
      ? rfcMatch[1].toUpperCase()
      : null;

  let legalName: string | null = null;
  const company = after(text, /Denominaci[oó]n\s*\/\s*Raz[oó]n\s+Social/);
  if (company) legalName = company;
  else {
    const parts = [
      after(text, /Nombre\s*\(s\)/),
      after(text, /Primer\s+Apellido/),
      after(text, /Segundo\s+Apellido/),
    ].filter((p): p is string => Boolean(p));
    if (parts.length > 0) legalName = parts.join(" ");
  }
  if (legalName) legalName = legalName.replace(/\s+/g, " ").toUpperCase();

  const zip = /C[oó]digo\s+Postal\s*:\s*(\d{5})/i.exec(text)?.[1] ?? null;

  // Only the "Regímenes" table: the obligations below repeat their names.
  const start = text.search(/Reg[ií]menes\s*:/i);
  const end = start >= 0 ? text.slice(start).search(/Obligaciones\s*:/i) : -1;
  const section =
    start >= 0 ? text.slice(start, end > 0 ? start + end : undefined) : "";
  const taxSystems: TaxSystem[] = [];
  for (const [pattern, code] of TAX_SYSTEM_PATTERNS)
    if (pattern.test(section) && !taxSystems.includes(code))
      taxSystems.push(code);

  return { rfc, legalName, zip, taxSystems };
}

/** True when the text looks like a constancia at all. */
export function looksLikeConstancia(raw: string): boolean {
  return (
    /Constancia de Situaci[oó]n Fiscal|C[EÉ]DULA DE IDENTIFICACI[OÓ]N FISCAL/i.test(
      raw,
    ) || /Registro Federal de Contribuyentes/i.test(raw)
  );
}
