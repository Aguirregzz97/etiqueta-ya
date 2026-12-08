import { SITE_DESCRIPTION } from "@/lib/site";
import { OG_SIZE, ogCard } from "@/lib/og/card";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "EtiquetaYa · Etiquetas personalizadas en Monterrey";

export default function Image() {
  return ogCard({
    title: "¿Para qué es tu etiqueta?",
    subtitle: SITE_DESCRIPTION,
    art: "home",
  });
}
