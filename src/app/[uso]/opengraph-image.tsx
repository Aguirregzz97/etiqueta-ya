import { notFound } from "next/navigation";
import { USE_PAGES, findUsePage } from "@/lib/label-uses";
import { OG_SIZE, ogCard } from "@/lib/og/card";

export const size = OG_SIZE;
export const contentType = "image/png";
// Only the use pages' images: any other address is a 404, never a crash.
export const dynamicParams = false;

export function generateStaticParams() {
  return USE_PAGES.map((p) => ({ uso: p.slug }));
}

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
