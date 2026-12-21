import Image from "next/image";
import { cn } from "@/lib/utils";

// The EtiquetaYa logo (public/brand/, traced from the Dec 2026 artwork):
// tag + "Etiqueta" + "ya". Both versions render and CSS shows the one for
// the theme (light: #101621 + #1D438C; dark: #F4F5F7 + #9DB8E9), so there's
// no flash while the theme loads. Size it by height.
const WIDTH = 5586;
const HEIGHT = 858;

export function BrandLogo({
  className,
}: {
  /** Height (and any spacing), e.g. "h-7". */
  className?: string;
}) {
  // No preload: it would fetch both versions early, and the SVG is 11 KB.
  const img = (src: string, visibility: string) => (
    <Image
      src={src}
      alt="EtiquetaYa"
      width={WIDTH}
      height={HEIGHT}
      className={cn("w-auto", visibility, className)}
    />
  );
  return (
    <>
      {img("/brand/etiquetaya-logo-light.svg", "block dark:hidden")}
      {img("/brand/etiquetaya-logo-dark.svg", "hidden dark:block")}
    </>
  );
}
