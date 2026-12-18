import { MapPinIcon } from "lucide-react";
import { PICKUP_PLACE } from "@/lib/pickup";
import { cn } from "@/lib/utils";

/** The pickup branch's address, hours (when set) and a "Cómo llegar" link. */
export function PickupPlace({ className }: { className?: string }) {
  return (
    <div className={cn("space-y-1.5 text-sm", className)}>
      <address className="text-muted-foreground not-italic">
        {PICKUP_PLACE.lines.map((line) => (
          <span key={line} className="block">
            {line}
          </span>
        ))}
      </address>
      {PICKUP_PLACE.hours ? (
        <p className="text-muted-foreground">Horario: {PICKUP_PLACE.hours}</p>
      ) : null}
      <a
        href={PICKUP_PLACE.mapsUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="text-brand-ink inline-flex items-center gap-1 font-medium underline-offset-4 hover:underline"
      >
        <MapPinIcon className="size-4" aria-hidden />
        Cómo llegar
        <span className="sr-only"> (Google Maps, se abre en otra pestaña)</span>
      </a>
    </div>
  );
}
