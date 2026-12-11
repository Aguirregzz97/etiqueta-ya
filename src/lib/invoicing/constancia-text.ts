// A PDF's text as lines that keep its columns, from pdf.js text items:
// items on the same baseline make one line, left to right, and a wide gap
// between them becomes 3 spaces (what `parseConstancia` splits columns on).
// Pure, so it runs the same in the browser and in tests.

export interface TextItem {
  str: string;
  /** pdf.js transform: [a, b, c, d, x, y]. */
  transform: number[];
  width: number;
}

export function layoutText(pages: TextItem[][]): string {
  const out: string[] = [];
  for (const items of pages) {
    const rows: { y: number; items: TextItem[] }[] = [];
    for (const item of items) {
      if (!item.str) continue;
      const y = item.transform[5];
      const row = rows.find((r) => Math.abs(r.y - y) < 2.5);
      if (row) row.items.push(item);
      else rows.push({ y, items: [item] });
    }
    rows.sort((a, b) => b.y - a.y);
    for (const row of rows) {
      row.items.sort((a, b) => a.transform[4] - b.transform[4]);
      let line = "";
      let end: number | null = null;
      for (const item of row.items) {
        const x = item.transform[4];
        if (end !== null) {
          const gap = x - end;
          line += gap > 12 ? "   " : gap > 1 ? " " : "";
        }
        line += item.str;
        end = x + item.width;
      }
      out.push(line);
    }
  }
  return out.join("\n");
}
