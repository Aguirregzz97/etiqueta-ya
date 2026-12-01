export interface NavLink {
  href: string;
  label: string;
  description: string;
}

export interface NavGroup {
  label: string;
  links: NavLink[];
}

export const NAV_GROUPS: readonly NavGroup[] = [
  {
    label: "Etiquetas personalizadas",
    links: [
      {
        href: "/etiquetas-digitales",
        label: "Digitales",
        description: "Satín o BOPP, laminado, cualquier forma y tamaño.",
      },
      {
        href: "/etiquetas-laser",
        label: "Láser",
        description: "Papel en 6 formatos carta, blanco y negro o color.",
      },
    ],
  },
  {
    label: "Para imprimir tú mismo",
    links: [
      {
        href: "/hojas-laser",
        label: "Hojas láser",
        description: "Hojas carta en blanco, paquetes de 100.",
      },
      {
        href: "/rollos-termicos",
        label: "Rollos térmicos",
        description: "4×6, 4×4, 4×2 y 4×1 in · 500 por rollo.",
      },
      {
        href: "/impresoras",
        label: "Impresoras",
        description: "Térmicas compactas de hasta 4 in.",
      },
      {
        href: "/software",
        label: "Software",
        description: "DinLabel para diseñar e imprimir etiquetas.",
      },
    ],
  },
];

/** Shown in the footer; null values are not rendered. */
export const CONTACT: { email: string | null; whatsapp: string | null } = {
  email: null,
  whatsapp: null,
};
