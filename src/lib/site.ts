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
    description: "La más económica, en hojas carta.",
  },
  {
    href: "/tienda",
    label: "Tienda",
    description: "Hojas, impresoras, rollos, ribbons y DinLabel.",
  },
];

/** Where "Crear etiqueta" goes. */
export const CREATE_LABEL_HREF = "/etiquetas-digitales";

/**
 * Shown in the footer and the cart's large-order notice; null values are not
 * rendered. TODO(owner): provisional, replace with the shop's own contact.
 */
export const CONTACT: { email: string | null; whatsapp: string | null } = {
  email: "aguirregzz97@gmail.com",
  whatsapp: "+52 81 1022 3215",
};
