import { MapPinIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** The opening of a main page: a wide title, one line on what it's for, and where we print. */
export function PageIntro({
  title,
  text,
  local = false,
  className,
}: {
  title: string;
  text: string;
  /** Adds "Impresas en Monterrey. Recoge aquí o te lo enviamos a todo México." */
  local?: boolean;
  className?: string;
}) {
  return (
    <header className={cn("space-y-3", className)}>
      <h1 className="text-4xl leading-[1.05] font-bold tracking-tight text-balance sm:text-5xl">
        {title}
      </h1>
      <p className="text-muted-foreground max-w-2xl text-lg text-pretty">
        {text}
      </p>
      {local ? (
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <MapPinIcon className="text-brand-ink size-4 shrink-0" aria-hidden />
          Impresas en Monterrey. Recoge aquí o te lo enviamos a todo México.
        </p>
      ) : null}
    </header>
  );
}
