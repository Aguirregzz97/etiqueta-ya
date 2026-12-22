import { LABEL_KINDS } from "./label-kinds";

/** The two kinds of custom label we print. */
export type LabelKind = "digital" | "laser";

export interface NavLink {
  href: string;
  label: string;
  /** One line under the link in the phone menu and the "Crear etiqueta" menu. */
  description: string;
  /** Set on the custom-label designers: they make up "Crear etiqueta". */
  kind?: LabelKind;
}

export type CreateOption = NavLink & { kind: LabelKind };

/** The navbar: two ways to create a label (from label-kinds.ts), and the shop. */
export const NAV_LINKS: readonly NavLink[] = [
  ...LABEL_KINDS.map((k) => ({
    href: k.href,
    label: k.name,
    description: k.summary,
    kind: k.kind,
  })),
  {
    href: "/tienda",
    label: "Tienda",
    description: "Hojas, impresoras de etiquetas, rollos y DinLabel.",
  },
];

/** "Crear etiqueta": the two kinds of custom label, from NAV_LINKS. */
export const CREATE_LABEL_OPTIONS: readonly CreateOption[] = NAV_LINKS.filter(
  (link): link is CreateOption => link.kind !== undefined,
);

/**
 * The shop's contact: the footer, the contact links (the cart's large-order
 * notice, the order page) and the customer emails' footer; the email is
 * also their replyTo (order and invoice emails). Null values are not
 * rendered.
 */
export const CONTACT: { email: string | null; whatsapp: string | null } = {
  email: "soporte@etiquetaya.com",
  // No "1" after 52: Mexico dropped it in 2020, and wa.me wants 52 + 10 digits.
  whatsapp: "+52 81 1778 0065",
};

/** The site's one-line description (search results and shares). */
export const SITE_DESCRIPTION =
  "Etiquetas para productos y en hoja carta con tu diseño, impresas en Monterrey y enviadas a todo México.";
