// A ready-made design (ready-designs.ts) as an SVG document: the picker's
// thumbnails (as an <img> data URL). The PDF (ready-design-pdf.ts) draws the
// same elements; system sans and serif fonts stand in for Helvetica and
// Times, close enough for a thumbnail. Pure.
import type { ReadyDrawing, ReadyFont } from "./ready-designs";

const FONT: Record<ReadyFont, string> = {
  sans: 'font-family="Helvetica, Arial, sans-serif"',
  sansBold: 'font-family="Helvetica, Arial, sans-serif" font-weight="700"',
  serifItalic:
    'font-family="Times New Roman, Times, serif" font-style="italic"',
};

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function readyDesignSvg(drawing: ReadyDrawing): string {
  const parts = drawing.elements.map((el) => {
    if (el.kind === "text") {
      const anchor =
        el.align === "center"
          ? "middle"
          : el.align === "right"
            ? "end"
            : "start";
      return `<text x="${el.x}" y="${el.y}" font-size="${el.size}" ${FONT[el.font]} text-anchor="${anchor}" fill="${el.color}">${esc(el.text)}</text>`;
    }
    if (el.kind === "line") {
      const dash = el.dash ? ` stroke-dasharray="${el.dash} ${el.dash}"` : "";
      return `<line x1="${el.x1}" y1="${el.y1}" x2="${el.x2}" y2="${el.y2}" stroke="${el.color}" stroke-width="${el.width}" stroke-linecap="round"${dash}/>`;
    }
    const stroke = el.stroke
      ? ` stroke="${el.stroke}" stroke-width="${el.strokeWidth ?? 0.04}" stroke-linecap="round" stroke-linejoin="round"`
      : "";
    return `<path d="${el.d}" transform="translate(${el.x} ${el.y}) scale(${el.size})" fill="${el.fill ?? "none"}"${stroke}/>`;
  });
  const { widthIn: w, heightIn: h } = drawing;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}in" height="${h}in"><rect width="${w}" height="${h}" fill="#ffffff"/>${parts.join("")}</svg>`;
}

/** For an <img src>. */
export const readyDesignDataUrl = (drawing: ReadyDrawing) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(readyDesignSvg(drawing))}`;
