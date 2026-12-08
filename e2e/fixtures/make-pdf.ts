/**
 * Builds a valid PDF with filled rectangle pages, so no binary fixture is
 * committed. `transparent`: only a small black bar on an unpainted page, like
 * PDFs that draw no background (e.g. ReportLab).
 */
export function makePdf(
  widthPt: number,
  heightPt: number,
  pages = 1,
  { transparent = false }: { transparent?: boolean } = {},
): Buffer {
  const content = transparent
    ? `0 0 0 rg 0 0 ${widthPt / 4} ${heightPt / 4} re f`
    : `1 0.4 0.2 rg 0 0 ${widthPt} ${heightPt} re f`;
  const pageIds = Array.from({ length: pages }, (_, i) => 4 + i);
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages} >>`,
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    ...pageIds.map(
      () =>
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${widthPt} ${heightPt}] /Contents 3 0 R >>`,
    ),
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets
    .map((o) => `${String(o).padStart(10, "0")} 00000 n \n`)
    .join("");
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, "latin1");
}
