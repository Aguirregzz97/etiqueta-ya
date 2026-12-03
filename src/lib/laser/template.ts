// A printable template for one laser label: the label's edge and a dashed
// safe area 1/16 in inside it. A minimal hand-written PDF (no dependency).
import { formatInches, type LaserFormat } from "./formats";

const PT = 72;
const SAFE_IN = 1 / 16;
const num = (n: number) => String(Number(n.toFixed(2)));

export function labelTemplatePdf(format: LaserFormat): string {
  const w = format.labelWidthIn * PT;
  const h = format.labelHeightIn * PT;
  const s = SAFE_IN * PT;
  const caption = `EtiquetaYa - plantilla ${formatInches(format.labelWidthIn)} x ${formatInches(format.labelHeightIn)} in - area segura punteada`;
  const fontSize = Math.max(4, Math.min(8, h / 10));
  const content = [
    "0.6 0.6 0.6 RG 0.5 w",
    `0.25 0.25 ${num(w - 0.5)} ${num(h - 0.5)} re S`,
    "[3 3] 0 d 0.26 0.32 0.85 RG",
    `${num(s)} ${num(s)} ${num(w - 2 * s)} ${num(h - 2 * s)} re S`,
    "[] 0 d BT 0.45 0.47 0.55 rg",
    `/F1 ${num(fontSize)} Tf ${num(s + 2)} ${num(s + 2)} Td (${caption.replace(/[()\\]/g, "\\$&")}) Tj ET`,
  ].join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(w)} ${num(h)}] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>`,
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefAt = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) out += `${String(o).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`;
  return out;
}
