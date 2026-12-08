import { labelKind } from "@/lib/label-kinds";
import { OG_SIZE, ogCard } from "@/lib/og/card";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = labelKind("digital").name;

export default function Image() {
  const k = labelKind("digital");
  return ogCard({ title: k.name, subtitle: k.promise, art: "planilla" });
}
