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
 * Shown in the footer and the cart's large-order notice; null values are not
 * rendered. TODO(owner): provisional, replace with the shop's own contact.
 */
export const CONTACT: { email: string | null; whatsapp: string | null } = {
  email: "aguirregzz97@gmail.com",
  whatsapp: "+52 81 1022 3215",
};

/** The site's one-line description (search results and shares). */
export const SITE_DESCRIPTION =
  "Etiquetas para productos y en hoja carta con tu diseño, impresas en Monterrey y enviadas a todo México.";
