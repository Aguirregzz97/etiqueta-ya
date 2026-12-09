import { CheckIcon } from "lucide-react";
import { formatPrice } from "@/lib/catalog/products";

/**
 * Under a custom label's price: when the job charge goes away ("Sin cargo
 * por trabajo desde $1,500"), or that it already did. Nothing when the
 * waiver is off or there's no charge to drop.
 */
export function WaiverNote({
  quote,
}: {
  quote: {
    fixedMxn: number;
    waiveFromMxn: number | null;
    fixedWaived: boolean;
  };
}) {
  if (quote.fixedWaived) {
    return (
      <p
        className="flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400"
        data-testid="waiver-note"
      >
        <CheckIcon className="size-3.5" aria-hidden />
        Sin cargo por trabajo
      </p>
    );
  }
  if (quote.waiveFromMxn === null || quote.fixedMxn <= 0) return null;
  return (
    <p className="text-muted-foreground text-xs" data-testid="waiver-note">
      Sin cargo por trabajo desde {formatPrice(quote.waiveFromMxn)} antes de IVA
    </p>
  );
}
