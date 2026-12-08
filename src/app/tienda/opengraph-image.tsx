import { OG_SIZE, ogCard } from "@/lib/og/card";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Imprime tus etiquetas tú mismo";

export default function Image() {
  return ogCard({
    title: "Imprime tus etiquetas tú mismo",
    subtitle: "Hojas, impresoras y rollos para imprimir tus propias etiquetas.",
    art: "printer",
  });
}
