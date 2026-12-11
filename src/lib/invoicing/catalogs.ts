// SAT catalogs the invoices need (CFDI 4.0), as the customer picks them:
// régimen fiscal (c_RegimenFiscal) and uso del CFDI (c_UsoCFDI), with which
// uses each régimen may take. Pure.

export const TAX_SYSTEMS = [
  { code: "601", label: "General de Ley Personas Morales" },
  { code: "603", label: "Personas Morales con Fines no Lucrativos" },
  { code: "605", label: "Sueldos y Salarios e Ingresos Asimilados a Salarios" },
  { code: "606", label: "Arrendamiento" },
  { code: "607", label: "Enajenación o Adquisición de Bienes" },
  { code: "608", label: "Demás ingresos" },
  {
    code: "610",
    label: "Residentes en el Extranjero sin Establecimiento Permanente",
  },
  { code: "611", label: "Ingresos por Dividendos (socios y accionistas)" },
  {
    code: "612",
    label: "Personas Físicas con Actividades Empresariales y Profesionales",
  },
  { code: "614", label: "Ingresos por intereses" },
  { code: "615", label: "Ingresos por obtención de premios" },
  { code: "616", label: "Sin obligaciones fiscales" },
  {
    code: "620",
    label: "Sociedades Cooperativas de Producción que difieren sus ingresos",
  },
  { code: "621", label: "Incorporación Fiscal" },
  {
    code: "622",
    label: "Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras",
  },
  { code: "623", label: "Opcional para Grupos de Sociedades" },
  { code: "624", label: "Coordinados" },
  {
    code: "625",
    label:
      "Actividades Empresariales con ingresos por Plataformas Tecnológicas",
  },
  { code: "626", label: "Régimen Simplificado de Confianza (RESICO)" },
] as const;

export type TaxSystem = (typeof TAX_SYSTEMS)[number]["code"];
export const TAX_SYSTEM_CODES = TAX_SYSTEMS.map((t) => t.code) as [
  TaxSystem,
  ...TaxSystem[],
];

/** Régimen as it reads in the constancia, to its code. */
export const TAX_SYSTEM_PATTERNS: [RegExp, TaxSystem][] = [
  [/general de ley personas morales/i, "601"],
  [/fines no lucrativos/i, "603"],
  [/sueldos y salarios/i, "605"],
  [/arrendamiento/i, "606"],
  [/enajenaci[oó]n o adquisici[oó]n de bienes/i, "607"],
  [/dem[aá]s ingresos/i, "608"],
  [/residentes en el extranjero/i, "610"],
  [/dividendos/i, "611"],
  [/actividades empresariales y profesionales/i, "612"],
  [/ingresos por intereses/i, "614"],
  [/premios/i, "615"],
  [/sin obligaciones fiscales/i, "616"],
  [/cooperativas de producci[oó]n/i, "620"],
  [/incorporaci[oó]n fiscal/i, "621"],
  [/agr[ií]colas, ganaderas/i, "622"],
  [/grupos de sociedades/i, "623"],
  [/coordinados/i, "624"],
  [/plataformas tecnol[oó]gicas/i, "625"],
  [/simplificado de confianza/i, "626"],
];

/** The uses a label shop's customer needs (the catalog has many more). */
export const CFDI_USES = [
  { code: "G03", label: "Gastos en general" },
  { code: "G01", label: "Adquisición de mercancías" },
  { code: "I04", label: "Equipo de cómputo y accesorios" },
  { code: "S01", label: "Sin efectos fiscales" },
] as const;

export type CfdiUse = (typeof CFDI_USES)[number]["code"];
export const CFDI_USE_CODES = CFDI_USES.map((u) => u.code) as [
  CfdiUse,
  ...CfdiUse[],
];

/**
 * Régimenes that may deduct (G01, G03, I04) per the SAT's c_UsoCFDI; the
 * rest (e.g. 605 sueldos y salarios) only take S01.
 */
const DEDUCTING: readonly string[] = [
  "601",
  "603",
  "606",
  "612",
  "620",
  "621",
  "622",
  "623",
  "624",
  "625",
  "626",
];

export function usesFor(taxSystem: string): CfdiUse[] {
  return DEDUCTING.includes(taxSystem) ? [...CFDI_USE_CODES] : ["S01"];
}

/** The use to start with for a régimen. */
export function defaultUse(taxSystem: string): CfdiUse {
  return usesFor(taxSystem)[0];
}

export function taxSystemLabel(code: string): string {
  return TAX_SYSTEMS.find((t) => t.code === code)?.label ?? code;
}

export function cfdiUseLabel(code: string): string {
  return CFDI_USES.find((u) => u.code === code)?.label ?? code;
}

/**
 * RFC: 3 letters (companies) or 4 (people), the date YYMMDD and a
 * 3-character homoclave.
 */
export const RFC_PATTERN = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/;

/** The generic RFCs: público en general and foreigners. */
export function isGenericRfc(rfc: string): boolean {
  return rfc === "XAXX010101000" || rfc === "XEXX010101000";
}

/** A company's RFC has 12 characters, a person's 13. */
export function isCompanyRfc(rfc: string): boolean {
  return rfc.length === 12;
}

/**
 * Payment form (c_FormaPago) from Stripe's card funding: credit card 04,
 * debit (and prepaid) 28. Unknown counts as credit, the common case.
 */
export function paymentFormFor(funding: string | null | undefined): string {
  return funding === "debit" || funding === "prepaid" ? "28" : "04";
}
