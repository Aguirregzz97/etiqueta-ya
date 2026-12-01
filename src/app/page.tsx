import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { ModeToggle } from "@/components/mode-toggle";

export default function Home() {
  return (
    <div className="relative flex flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
      <div className="absolute top-4 right-4">
        <ModeToggle />
      </div>
      <h1 className="text-3xl font-semibold tracking-tight">EtiquetaYa</h1>
      <p className="text-muted-foreground max-w-md">
        Sube tu diseño, elige material y acabado, y recibe tus etiquetas
        impresas y cortadas.
      </p>
      <Link href="/etiquetas-digitales" className={buttonVariants()}>
        Comenzar
      </Link>
    </div>
  );
}
