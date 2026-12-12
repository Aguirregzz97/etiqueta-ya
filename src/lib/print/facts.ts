// What to print for a custom label line, as data: sheets, B/N or color,
// material or format, which files and any warnings. The admin order page
// and the shop email both render it, so they always agree. Pure.
import { digitalLabelKind } from "@/lib/cart/kinds/digital-label";
import { laserLabelKind } from "@/lib/cart/kinds/laser-label";
import { LAMINATES, MATERIALS } from "@/lib/configurator/options";
import { findLaserFormat, type LaserFormatId } from "@/lib/laser/formats";
import { staffLabel } from "@/lib/label-kinds";
import type { DigitalSettings, LaserSettings } from "@/lib/settings/schema";
import { bleedNearMarks, marksClear, printLayout } from "./line-layout";
import {
  bleedInOf,
  originalPlanilla,
  withPlanilla,
  type PlanillaAdjust,
} from "./planilla-adjust";
import { placeable } from "./placeable";
import { digitalForLine, laserForLine } from "./print-spec";

export interface PrintFile {
  label: "Planilla (PDF)" | "Corte (PLT)" | "Hoja (PDF)";
  path: string;
  primary: boolean;
}
export interface PrintNotice {
  tone: "info" | "warn" | "error";
  text: string;
}
export type PrintFacts =
  | {
      kind: "digital";
      ok: true;
      sheets: number;
      perSheet: number;
      /** The planilla version these counts are for (0 = the original). */
      version: number;
      quantity: number;
      material: string;
      laminate: string;
      files: PrintFile[];
      notices: PrintNotice[];
    }
  | {
      kind: "laser";
      ok: true;
      sheets: number;
      perSheet: number;
      quantity: number;
      print: "bw" | "color";
      files: PrintFile[];
      notices: PrintNotice[];
    }
  | { kind: "digital" | "laser"; ok: false; notices: PrintNotice[] };
export interface PrintLine {
  orderId: string;
  position: number;
  kind: string;
  config: unknown;
  printSpec: unknown;
  quantity: number;
  /**
   * Digital lines: staff's newest planilla correction, whose files are the
   * ones to print (the counts follow it). None at checkout.
   */
  planilla?: { version: number; adjust: PlanillaAdjust } | null;
}

const base = (l: PrintLine) =>
  `/api/admin/pedidos/${l.orderId}/lineas/${l.position}`;

export function printFacts(
  line: PrintLine,
  settings: { digital: DigitalSettings; laser: LaserSettings },
): PrintFacts | null {
  if (line.kind === "laser-label") {
    const parsed = laserLabelKind.schema.safeParse(line.config);
    if (!parsed.success) return null;
    const { formatId, print, labels, design } = parsed.data;
    const format = findLaserFormat(formatId);
    if (!format) {
      return {
        kind: "laser",
        ok: false,
        notices: [
          {
            tone: "error",
            text: "Este formato ya no existe; prepara la hoja a mano.",
          },
        ],
      };
    }
    const { laser, frozen } = laserForLine(
      settings.laser,
      formatId as LaserFormatId,
      line.printSpec,
    );
    const notices: PrintNotice[] = [];
    if (!placeable(design.format))
      notices.push({
        tone: "warn",
        text: `Este diseño (${design.format.toUpperCase()}) no se coloca solo: la hoja trae el lugar de cada etiqueta para colocarlo a mano.`,
      });
    if (!frozen)
      notices.push({
        tone: "info",
        text: "Pedido anterior a guardar la hoja: usa los ajustes actuales.",
      });
    return {
      kind: "laser",
      ok: true,
      sheets: Math.max(laser.minSheets, Math.ceil(labels / format.perSheet)),
      perSheet: format.perSheet,
      quantity: line.quantity,
      print,
      files: [
        { label: "Hoja (PDF)", path: `${base(line)}/hoja.pdf`, primary: true },
      ],
      notices,
    };
  }
  if (line.kind !== "digital-label") return null;
  const parsed = digitalLabelKind.schema.safeParse(line.config);
  if (!parsed.success) return null;
  const config = parsed.data;
  const { digital, frozen } = digitalForLine(settings.digital, line.printSpec);
  const adjusted = line.planilla ?? null;
  const layout = printLayout(
    config,
    adjusted ? withPlanilla(digital, adjusted.adjust) : digital,
  );
  if (layout.perSheet === 0) {
    return {
      kind: "digital",
      ok: false,
      notices: [
        {
          tone: "error",
          text: "Esta medida ya no cabe en la planilla con los ajustes actuales.",
        },
      ],
    };
  }
  const notices: PrintNotice[] = [];
  const format = config.design.format;
  if (!placeable(format))
    notices.push({
      tone: "warn",
      text: `Este diseño (${format.toUpperCase()}) no se coloca solo: la planilla trae las marcas y el lugar de cada etiqueta para colocarlo a mano.`,
    });
  if (!frozen)
    notices.push({
      tone: "info",
      text: "Pedido anterior a guardar la planilla: usa los ajustes actuales.",
    });
  // The bleed the files use: the correction's, or today's capped at half
  // the line's space (as the original planilla prints it).
  if (adjusted) {
    if (bleedNearMarks(layout, config, bleedInOf(adjusted.adjust)))
      notices.push({
        tone: "warn",
        text: `El sangrado del Ajuste ${adjusted.version} llega a las marcas de registro: la cortadora podría no leerlas.`,
      });
  } else if (!marksClear(layout, bleedInOf(originalPlanilla(digital))))
    notices.push({
      tone: "error",
      text: `Los márgenes de la planilla tocan las marcas de registro: revisa Ajustes → ${staffLabel("digital")}.`,
    });
  return {
    kind: "digital",
    ok: true,
    sheets: layout.sheets,
    perSheet: layout.perSheet,
    version: adjusted?.version ?? 0,
    quantity: line.quantity,
    material:
      MATERIALS.find((m) => m.id === config.material)?.label ?? config.material,
    laminate:
      LAMINATES.find((l) => l.id === config.laminate)?.label ?? config.laminate,
    files: [
      {
        label: "Planilla (PDF)",
        path: `${base(line)}/planilla.pdf`,
        primary: true,
      },
      { label: "Corte (PLT)", path: `${base(line)}/corte.plt`, primary: false },
    ],
    notices,
  };
}

/** "20 hojas (2 × 10)" when the line was paid more than once. */
export function sheetsText(
  f: { sheets: number; quantity: number },
  one: string,
  many: string,
): string {
  const total = f.sheets * f.quantity;
  const word = total === 1 ? one : many;
  return f.quantity > 1
    ? `${total} ${word} (${f.quantity} × ${f.sheets})`
    : `${total} ${word}`;
}
