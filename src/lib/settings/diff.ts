// Spanish one-liners for the settings history ("Láser · utilidad 0 % → 10 %").
import { LASER_FORMATS } from "@/lib/laser/formats";
import {
  BOX_SIZES,
  SHIPPING_CARRIERS,
  INVOICE_LINE_KINDS,
  type Settings,
} from "./schema";

const pct = (n: number) => `${Number((n * 100).toFixed(2))} %`;
const inch = (n: number) => `${Number(n.toFixed(4))}″`;
const mm = (n: number) => `${Number(n.toFixed(2))} mm`;
const mxn = (n: number) =>
  `$${n.toLocaleString("es-MX", { maximumFractionDigits: 2 })} MXN`;
const usd = (n: number) =>
  `${n.toLocaleString("es-MX", { maximumFractionDigits: 4 })} USD`;
const sheets = (n: number) => `${n.toLocaleString("es-MX")} hojas`;
const planillas = (n: number) => `${n.toLocaleString("es-MX")} planillas`;
const grams = (n: number) => `${n.toLocaleString("es-MX")} g`;
const cm = (n: number) => `${n.toLocaleString("es-MX")} cm`;
const kg = (n: number) => `${n.toLocaleString("es-MX")} kg`;

type Field = {
  label: string;
  get: (s: Settings) => number;
  show: (n: number) => string;
};

const BOX_NAME = { small: "chica", tabloid: "tabloide", large: "grande" };

const FIELDS: Field[] = [
  { label: "Digital · utilidad", get: (s) => s.digital.utilidad, show: pct },
  { label: "Digital · comisión", get: (s) => s.digital.comision, show: pct },
  {
    label: "Digital · cargo por trabajo",
    get: (s) => s.digital.fixedMxn,
    show: mxn,
  },
  {
    label: "Digital · sin cargo por trabajo desde",
    get: (s) => s.digital.waiveFixedFromMxn,
    show: mxn,
  },
  {
    label: "Digital · pedido mínimo",
    get: (s) => s.digital.minSheets,
    show: planillas,
  },
  {
    label: "Digital · margen de hoja izquierda/derecha",
    get: (s) => s.digital.sheetMarginXIn,
    show: inch,
  },
  {
    label: "Digital · margen de hoja arriba/abajo",
    get: (s) => s.digital.sheetMarginYIn,
    show: inch,
  },
  {
    label: "Digital · separación entre etiquetas",
    get: (s) => s.digital.labelGapMm,
    show: mm,
  },
  {
    label: "Digital · sangrado",
    get: (s) => s.digital.bleedMm,
    show: mm,
  },
  {
    label: "Digital · espacio libre junto a las marcas",
    get: (s) => s.digital.markClearanceMm,
    show: mm,
  },
  { label: "Láser · utilidad", get: (s) => s.laser.utilidad, show: pct },
  { label: "Láser · comisión", get: (s) => s.laser.comision, show: pct },
  {
    label: "Láser · pedido mínimo",
    get: (s) => s.laser.minSheets,
    show: sheets,
  },
  {
    label: "Láser · sin cargo por trabajo desde",
    get: (s) => s.laser.waiveFixedFromMxn,
    show: mxn,
  },
  ...(
    [
      ["bw", "blanco y negro"],
      ["color", "a color"],
    ] as const
  ).flatMap(([key, name]): Field[] => [
    {
      label: `Láser · ${name} · costo por hoja`,
      get: (s) => s.laser[key].sheetUsd,
      show: usd,
    },
    {
      label: `Láser · ${name} · cargo por trabajo`,
      get: (s) => s.laser[key].fixedMxn,
      show: mxn,
    },
  ]),
  ...LASER_FORMATS.flatMap((f): Field[] => [
    {
      label: `Láser · ${f.perSheet} por hoja · margen superior`,
      get: (s) => s.laser.formats[f.id].marginTopIn,
      show: inch,
    },
    {
      label: `Láser · ${f.perSheet} por hoja · margen izquierdo`,
      get: (s) => s.laser.formats[f.id].marginLeftIn,
      show: inch,
    },
    {
      label: `Láser · ${f.perSheet} por hoja · separación entre columnas`,
      get: (s) => s.laser.formats[f.id].gapXIn,
      show: inch,
    },
    {
      label: `Láser · ${f.perSheet} por hoja · separación entre filas`,
      get: (s) => s.laser.formats[f.id].gapYIn,
      show: inch,
    },
  ]),
  {
    label: "Tienda · hojas · utilidad",
    get: (s) => s.tienda.hojasLaser.utilidad,
    show: pct,
  },
  {
    label: "Tienda · hojas · comisión",
    get: (s) => s.tienda.hojasLaser.comision,
    show: pct,
  },
  {
    label: "Tienda · hojas · costo por hoja",
    get: (s) => s.tienda.hojasLaser.sheetUsd,
    show: usd,
  },
  {
    label: "Tienda · hojas · hojas por paquete",
    get: (s) => s.tienda.hojasLaser.packSheets,
    show: sheets,
  },
  {
    label: "Envío · extra sobre la cotización",
    get: (s) => s.envio.extraMxn,
    show: mxn,
  },
  ...(
    [
      ["planillaG", "planilla"],
      ["letterSheetG", "hoja carta"],
      ["rollG", "rollo"],
      ["printerG", "impresora"],
      ["ribbonG", "ribbon"],
    ] as const
  ).map(([key, name]) => ({
    label: `Envío · peso de ${name}`,
    get: (s: Settings) => s.envio.weights[key],
    show: grams,
  })),
  ...BOX_SIZES.flatMap((size) =>
    (
      [
        ["lengthCm", "largo", cm],
        ["widthCm", "ancho", cm],
        ["heightCm", "alto", cm],
        ["maxKg", "hasta", kg],
      ] as const
    ).map(([key, name, show]) => ({
      label: `Envío · caja ${BOX_NAME[size]} · ${name}`,
      get: (s: Settings) => s.envio.boxes[size][key],
      show,
    })),
  ),
];

const emails = (list: string[]) => (list.length ? list.join(", ") : "ninguno");

export function diffSettings(before: Settings, after: Settings): string[] {
  const lines = FIELDS.filter((f) => f.get(before) !== f.get(after)).map(
    (f) => `${f.label} ${f.show(f.get(before))} → ${f.show(f.get(after))}`,
  );
  const was = before.avisos.notifyEmails;
  const now = after.avisos.notifyEmails;
  if (was.join("\n") !== now.join("\n")) {
    lines.push(`Avisos · correos ${emails(was)} → ${emails(now)}`);
  }
  const env = (s: Settings) => ({
    carriers: SHIPPING_CARRIERS.filter((c) => s.envio.carriers.includes(c)),
  });
  const wasC = env(before).carriers.join(", ");
  const nowC = env(after).carriers.join(", ");
  if (wasC !== nowC) lines.push(`Envío · paqueterías ${wasC} → ${nowC}`);
  if (before.envio.branchDropOff !== after.envio.branchDropOff)
    lines.push(
      `Envío · llevar a sucursal ${before.envio.branchDropOff ? "sí" : "no"} → ${after.envio.branchDropOff ? "sí" : "no"}`,
    );
  if (
    JSON.stringify(before.envio.origin) !== JSON.stringify(after.envio.origin)
  )
    lines.push("Envío · dirección de origen actualizada");
  if (before.envio.originPostalCode !== after.envio.originPostalCode)
    lines.push(
      `Envío · CP de origen ${before.envio.originPostalCode} → ${after.envio.originPostalCode}`,
    );
  if (before.facturacion.globalFrom !== after.facturacion.globalFrom)
    lines.push(
      `Facturación · global desde ${before.facturacion.globalFrom || "(contador)"} → ${after.facturacion.globalFrom || "(contador)"}`,
    );
  for (const kind of INVOICE_LINE_KINDS) {
    const a = before.facturacion.keys[kind];
    const b = after.facturacion.keys[kind];
    if (a.product !== b.product || a.unit !== b.unit)
      lines.push(
        `Facturación · claves ${kind} ${a.product}/${a.unit} → ${b.product}/${b.unit}`,
      );
  }
  return lines;
}
