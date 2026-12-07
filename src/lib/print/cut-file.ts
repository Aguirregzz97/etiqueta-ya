// The cut file for a digital-label line: every label's outline on the
// planilla, in the cutter's frame. Pure.
import type { LabelConfig } from "@/lib/configurator/types";
import { toCutter } from "./frame";
import type { PrintLayout } from "./line-layout";
import { labelOutline, placeOutline } from "./outline";
import { writePlt } from "./plt";

export function buildCutFile(
  name: string,
  layout: PrintLayout,
  config: Pick<LabelConfig, "shape" | "widthIn" | "heightIn">,
): string {
  const outline = labelOutline(config.shape, config.widthIn, config.heightIn);
  const outlines = layout.placements.map((p) =>
    placeOutline(outline, p, layout.origin).map(([x, y]) =>
      toCutter(x, y, layout.orientation),
    ),
  );
  return writePlt(name, outlines);
}
