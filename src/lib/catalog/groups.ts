import type { ProductSlug } from "./products";

/**
 * The Tienda, grouped by the printer each product is for, so products that
 * work together sit together. A product can be in several groups (DinLabel
 * works with both printers); "Todo" lists each product once.
 */
export const SHOP_GROUPS: {
  /** ?categoria= on /tienda. */
  id: string;
  title: string;
  text: string;
  /** How to recognise the printer, or what it needs. */
  hint: string;
  slugs: ProductSlug[];
}[] = [
  {
    id: "laser",
    title: "Con tu impresora de casa u oficina",
    text: "Hojas tamaño carta de etiquetas, ya precortadas.",
    hint: "Funcionan en impresoras láser y de tinta.",
    slugs: ["hojas-laser", "software"],
  },
  {
    id: "termica",
    title: "Con una impresora de etiquetas",
    text: "Una impresora pequeña que imprime rollos de etiquetas, una tras otra. Ideal para envíos e inventario.",
    hint: "Usa rollos 4×6, 4×4, 4×2 o 4×1 in y una cinta (ribbon). No usa tinta ni tóner.",
    slugs: ["impresoras", "rollos-termicos", "ribbons", "software"],
  },
];

/** Every product in the Tienda, once, in group order. */
export function allShopSlugs(): ProductSlug[] {
  return [...new Set(SHOP_GROUPS.flatMap((g) => g.slugs))];
}
