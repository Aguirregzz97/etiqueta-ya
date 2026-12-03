import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { SheetDiagram } from "@/components/site/sheet-diagram";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { LASER_FORMATS, formatInches } from "@/lib/laser/formats";

export const metadata: Metadata = {
  title: "Etiquetas láser personalizadas · EtiquetaYa",
  description:
    "Etiquetas de papel impresas en 5 formatos carta, en blanco y negro o a color. Ideales para códigos de barras y etiquetas de regalo.",
};

export default function EtiquetasLaserPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-12 px-4 py-12 lg:px-8 lg:py-20">
      <header className="max-w-2xl space-y-4">
        <Badge variant="secondary" className="rise-in">
          Próximamente
        </Badge>
        <h1
          className="rise-in text-4xl font-semibold tracking-tight text-balance sm:text-5xl"
          style={{ "--i": 1 } as CSSProperties}
        >
          Etiquetas láser personalizadas
        </h1>
        <p
          className="rise-in text-muted-foreground text-lg text-pretty"
          style={{ "--i": 2 } as CSSProperties}
        >
          Sube tu diseño y lo imprimimos en papel, en blanco y negro o a color.
          Ideales para códigos de barras, inventario y etiquetas de regalo.
        </p>
      </header>
      <ul className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
        {LASER_FORMATS.map((f) => (
          <li key={f.id} className="reveal space-y-2 text-center">
            <SheetDiagram format={f} />
            <p className="text-sm font-medium">{f.perSheet} por hoja</p>
            <p className="text-muted-foreground text-xs">
              {formatInches(f.labelWidthIn)} × {formatInches(f.labelHeightIn)}{" "}
              in
            </p>
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground">
        ¿Prefieres imprimirlas tú?{" "}
        <Link
          href="/hojas-laser"
          className={buttonVariants({ variant: "link", className: "px-0" })}
        >
          Ver hojas láser en blanco
        </Link>
      </p>
    </main>
  );
}
