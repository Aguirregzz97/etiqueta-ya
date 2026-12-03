export interface NavLink {
  href: string;
  label: string;
  /** One line under the link in the phone menu. */
  description: string;
  /** Small tag next to the label (e.g. "Pronto"). */
  tag?: string;
}

/** The navbar: two ways to create a label, and the shop. */
export const NAV_LINKS: readonly NavLink[] = [
  {
    href: "/etiquetas-digitales",
    label: "Etiqueta digital",
    description: "Cualquier forma y tamaño, resistente.",
  },
  {
    href: "/etiquetas-laser",
    label: "Etiqueta láser",
    description: "Más económica, en hojas carta.",
    tag: "Pronto",
  },
  {
    href: "/tienda",
    label: "Tienda",
    description: "Hojas, impresoras, rollos, ribbons y DinLabel.",
  },
];

/** Where "Crear etiqueta" goes. */
export const CREATE_LABEL_HREF = "/etiquetas-digitales";

/** Shown in the footer; null values are not rendered. */
export const CONTACT: { email: string | null; whatsapp: string | null } = {
  email: null,
  whatsapp: null,
};
