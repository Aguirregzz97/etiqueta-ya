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

/** The navbar: two ways to create a label, and the shop. */
export const NAV_LINKS: readonly NavLink[] = [
  {
    href: "/etiquetas-digitales",
    label: "Etiqueta digital",
    description: "Cualquier forma y tamaño, en papel o plástico resistente.",
    kind: "digital",
  },
  {
    href: "/etiquetas-laser",
    label: "Etiqueta láser",
    description: "Tamaños estándar en hojas carta. La más económica.",
    kind: "laser",
  },
  {
    href: "/tienda",
    label: "Tienda",
    description: "Hojas, impresoras, rollos, ribbons y DinLabel.",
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
