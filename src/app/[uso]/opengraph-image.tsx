import { notFound } from "next/navigation";
import { findUsePage } from "@/lib/label-uses";
import { OG_SIZE, ogCard } from "@/lib/og/card";

export const size = OG_SIZE;
export const contentType = "image/png";
// Drawn on request, with no `dynamicParams = false`: with generateImageMetadata
// Next prerenders none of these, so that would make every image a 404 in
// production. `Image` answers 404 to any address that isn't a use page.

export async function generateImageMetadata({
  params,
}: {
  params: Promise<{ uso: string }>;
}) {
  const page = findUsePage((await params).uso);
  return [{ id: "card", alt: page?.name ?? "EtiquetaYa", size, contentType }];
}

export default async function Image({
  params,
}: {
  params: Promise<{ uso: string }>;
}) {
  const page = findUsePage((await params).uso);
  if (!page) notFound();
  return ogCard({
    title: page.name,
    subtitle: page.lead,
    art: page.kind === "digital" ? "planilla" : "sheet",
  });
}
