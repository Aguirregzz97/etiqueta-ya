import { PDFDocument, StandardFonts } from "pdf-lib";

/**
 * A made-up Constancia de Situación Fiscal laid out like the SAT's (labels
 * in one column, values in another), with the SAT's test taxpayer and two
 * régimenes, so no real document is committed.
 */
export async function makeConstancia(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  let y = 740;
  const line = (label: string, value = "", gap = 18) => {
    page.drawText(label, { x: 40, y, size: 10, font });
    if (value) page.drawText(value, { x: 260, y, size: 10, font });
    y -= gap;
  };
  line("CÉDULA DE IDENTIFICACIÓN FISCAL");
  line("Registro Federal de Contribuyentes");
  line("Datos de Identificación del Contribuyente:");
  line("RFC:", "PEGJ800101AB1");
  line("Nombre (s):", "JUAN CARLOS");
  line("Primer Apellido:", "PÉREZ");
  line("Segundo Apellido:", "GARZA");
  line("Código Postal:64000");
  line("Regímenes:");
  line("Régimen de Sueldos y Salarios e Ingresos Asimilados a Salarios");
  line("Régimen Simplificado de Confianza");
  line("Obligaciones:");
  return Buffer.from(await doc.save());
}
