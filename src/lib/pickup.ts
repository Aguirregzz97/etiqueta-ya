// Where "Recoger en Monterrey" orders are collected: the cart's delivery
// choice, the payment step, the order page, the customer emails, the footer
// and the home FAQ all read it from here (PickupPlace shows it with a
// "Cómo llegar" link). No imports, so any module can use it.

const COLONIA = "Burócratas del Estado";

export const PICKUP_PLACE: {
  name: string;
  /** The neighborhood, for short mentions ("en Burócratas del Estado"). */
  colonia: string;
  /** Street, colonia, CP and city, one per line. */
  lines: readonly string[];
  mapsUrl: string;
  /** Opening hours; null hides them. */
  hours: string | null;
} = {
  name: "Nuestra sucursal",
  colonia: COLONIA,
  lines: ["C. Joaquín García 256", COLONIA, "64380 Monterrey, N.L."],
  mapsUrl: "https://maps.app.goo.gl/DcEAyYvABT9KgFVk9",
  hours: "Lunes a viernes, 8:30 a 18:00",
};
