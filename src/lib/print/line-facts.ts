// A custom label line's print facts as the order page shows them: the
// digital line counts its newest planilla version, when staff saved one.
// Pure; shared by the line's print block and the order's summary.
import type { SavedVersion } from "./adjustments";
import { printFacts, type PrintFacts } from "./facts";
import type { DigitalSettings, LaserSettings } from "@/lib/settings/schema";

export function lineFacts(
  line: {
    orderId: string;
    position: number;
    kind: string;
    config: unknown;
    printSpec: unknown;
    quantity: number;
  },
  settings: { digital: DigitalSettings; laser: LaserSettings },
  versions: SavedVersion[] = [],
): PrintFacts | null {
  const newestPlanilla = versions.findLast((v) => v.gapMm !== null);
  return printFacts(
    {
      ...line,
      planilla:
        line.kind === "digital-label" && newestPlanilla?.gapMm != null
          ? {
              version: newestPlanilla.version,
              adjust: {
                gapMm: newestPlanilla.gapMm,
                bleedMm: newestPlanilla.bleedMm,
              },
            }
          : null,
    },
    settings,
  );
}
