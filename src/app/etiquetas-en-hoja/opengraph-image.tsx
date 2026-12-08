import { labelKind } from "@/lib/label-kinds";
import { OG_SIZE, ogCard } from "@/lib/og/card";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = labelKind("laser").name;

export default function Image() {
  const k = labelKind("laser");
  return ogCard({ title: k.name, subtitle: k.promise, art: "sheet" });
}
