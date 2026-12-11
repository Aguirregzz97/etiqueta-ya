// A customer's billing data (datos de facturación), as CFDI 4.0 needs it
// and the SAT checks it: RFC, name exactly as in the constancia, the
// fiscal address's postal code, régimen and the use. Pure.
import { z } from "zod";
import {
  CFDI_USE_CODES,
  RFC_PATTERN,
  TAX_SYSTEM_CODES,
  isGenericRfc,
  usesFor,
} from "./catalogs";

export interface BillingData {
  rfc: string;
  /** Nombre o razón social, as in the constancia (no "S.A. de C.V."). */
  legalName: string;
  /** Código postal del domicilio fiscal. */
  zip: string;
  taxSystem: string;
  cfdiUse: string;
  /** Where the invoice goes (the order's email when empty). */
  email: string;
}

/** An order's billing data: what it's invoiced to, and its Facturapi customer. */
export interface OrderBilling extends BillingData {
  facturapiCustomerId: string;
}

/** "S.A. DE C.V.", "S. DE R.L. DE C.V."…: the SAT wants the name without it. */
const SOCIETARY =
  /[\s,]+(S\.?\s?A\.?\s?P\.?\s?I\.?|S\.?\s?A\.?\s?S\.?|S\.?\s?A\.?|S\.?\s?DE\s?R\.?\s?L\.?|S\.?\s?C\.?|A\.?\s?C\.?)(\s+DE\s+C\.?\s?V\.?)?\.?$/i;

/** The name as the SAT has it: capitals, single spaces, no societary suffix. */
export function normalizeLegalName(name: string): string {
  return name
    .normalize("NFC")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(SOCIETARY, "")
    .trim();
}

export const billingDataSchema = z
  .object({
    rfc: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase().replace(/[\s-]/g, ""))
      .pipe(
        z
          .string()
          .regex(
            RFC_PATTERN,
            "Revisa el RFC: 12 caracteres para empresas, 13 para personas.",
          )
          .refine(
            (v) => !isGenericRfc(v),
            "Para facturar a público en general no hace falta pedir factura.",
          ),
      ),
    legalName: z
      .string()
      .transform(normalizeLegalName)
      .pipe(
        z
          .string()
          .min(1, "Escribe el nombre o razón social.")
          .max(250, "Máximo 250 caracteres."),
      ),
    zip: z
      .string()
      .trim()
      .regex(/^\d{5}$/, "Escribe el código postal de 5 dígitos."),
    taxSystem: z.enum(TAX_SYSTEM_CODES, "Elige tu régimen fiscal."),
    cfdiUse: z.enum(CFDI_USE_CODES, "Elige el uso del CFDI."),
    email: z.union([
      z.literal(""),
      z.string().trim().pipe(z.email("Escribe un correo válido.")),
    ]),
  })
  .refine((b) => usesFor(b.taxSystem).includes(b.cfdiUse as never), {
    message: "Ese uso no aplica a tu régimen fiscal.",
    path: ["cfdiUse"],
  });

export function validateBilling(
  input: unknown,
):
  | { ok: true; data: BillingData }
  | { ok: false; errors: Partial<Record<keyof BillingData, string>> } {
  const parsed = billingDataSchema.safeParse(input);
  if (parsed.success) return { ok: true, data: parsed.data };
  const errors: Partial<Record<keyof BillingData, string>> = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path[0] as keyof BillingData;
    errors[key] ??= issue.message;
  }
  return { ok: false, errors };
}

export const EMPTY_BILLING: BillingData = {
  rfc: "",
  legalName: "",
  zip: "",
  taxSystem: "",
  cfdiUse: "G03",
  email: "",
};
