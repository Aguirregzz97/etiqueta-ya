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
  slugs: ProductSlug[];
}[] = [
  {
    id: "laser",
    title: "Para impresora láser",
    text: "Hojas carta en blanco para la impresora láser que ya tienes, y el software para diseñar tus etiquetas.",
    slugs: ["hojas-laser", "software"],
  },
  {
    id: "termica",
    title: "Para impresora térmica",
    text: "Una impresora compacta, sus rollos y ribbons, y el software para diseñar tus etiquetas.",
    slugs: ["impresoras", "rollos-termicos", "ribbons", "software"],
  },
];

/** Every product in the Tienda, once, in group order. */
export function allShopSlugs(): ProductSlug[] {
  return [...new Set(SHOP_GROUPS.flatMap((g) => g.slugs))];
}
