import "server-only";
// The planilla of a digital line in one version (0 = the original): the
// line's frozen settings with that version's space, and its bleed. The
// planilla PDF and the cut file both read it, so they always match.
import type { DigitalSettings } from "@/lib/settings/schema";
import { getPlanillaAdjustment } from "./adjustments";
import { printLayout, type PrintLayout } from "./line-layout";
import {
  bleedInOf,
  originalPlanilla,
  withPlanilla,
  type PlanillaAdjust,
} from "./planilla-adjust";
import { digitalForLine } from "./print-spec";
import type { PrintSource } from "./server";

/** `?ajuste=N`: null for the original, NaN for a malformed one. */
export function versionParam(request: Request): number | null {
  const ajuste = new URL(request.url).searchParams.get("ajuste");
  if (ajuste === null) return null;
  // Whole numbers only: a malformed one must not quietly serve another.
  return /^\d{1,6}$/.test(ajuste) ? Number(ajuste) : NaN;
}

export async function planillaVersion(
  orderId: string,
  position: string,
  source: PrintSource,
  current: DigitalSettings,
  version: number | null,
): Promise<{
  layout: PrintLayout;
  adjust: PlanillaAdjust;
  bleedIn: number;
} | null> {
  const { digital } = digitalForLine(current, source.printSpec);
  const adjust =
    version === null || version === 0
      ? originalPlanilla(digital)
      : await getPlanillaAdjustment(orderId, Number(position), version);
  if (!adjust) return null;
  const layout = printLayout(source.config, withPlanilla(digital, adjust));
  if (layout.perSheet === 0) return null;
  return { layout, adjust, bleedIn: bleedInOf(adjust) };
}
