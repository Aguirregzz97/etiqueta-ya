// The cut file for the Shark SD cutter, byte for byte like the AIDCut
// plugin's: a header the cutter reads (name, size, point count, the mark
// layout), 1025 spaces, then HPGL. Pure; coordinates are cutter units
// (src/lib/print/frame.ts).
import { MARK_SPAN_UNITS } from "./frame";

/** The plugin pads its header with exactly this many spaces. */
const HEADER_PADDING = 1025;
/** SIZE counts the file minus these bytes. */
const SIZE_OFFSET = 7;

/** A name the header can carry: ASCII, no ";" (accents dropped). */
export function pltName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\x20-\x7e]/g, "")
    .replace(/;/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** HPGL for closed outlines: each from its first point, around, and back. */
export function writePlt(name: string, outlines: [number, number][][]): string {
  const xy = ([x, y]: [number, number]) => `${x},${y}`;
  let coords = 0;
  let body = "IN;PA;";
  for (const outline of outlines) {
    if (outline.length < 2) continue;
    const first = outline[0];
    body += `PU${xy(first)};`;
    // The plugin starts every cut with a PD on the same point.
    for (const p of outline) body += `PD${xy(p)};`;
    body += `PU${xy(first)};`;
    coords += outline.length + 2;
  }
  body += `PU${MARK_SPAN_UNITS.x},0;!PG;END;`;
  coords += 1;

  const head = (size: number) =>
    `CR;NAME${pltName(name)}Cut.plt;SIZE${size}Bytes;COR${coords};SC1;MN4;MK1;MR1;TB25;${MARK_SPAN_UNITS.x},${MARK_SPAN_UNITS.y},400,400;CT1;`;
  // SIZE is part of the header, so its own digits count: settle it.
  let size = 0;
  for (let i = 0; i < 3; i++) {
    size = head(size).length + HEADER_PADDING + body.length - SIZE_OFFSET;
  }
  return head(size) + " ".repeat(HEADER_PADDING) + body;
}
