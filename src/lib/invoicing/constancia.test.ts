import { describe, expect, it } from "vitest";
import { looksLikeConstancia, parseConstancia } from "./constancia";
import { layoutText } from "./constancia-text";

// Laid out like the SAT's PDF (made-up person).
const PERSON = `CÉDULA DE IDENTIFICACIÓN FISCAL
Registro Federal de Contribuyentes
Datos de Identificación del Contribuyente:
RFC:                                               PEGJ800101AB1
CURP:                                              PEGJ800101HNLRRN09
Nombre (s):                                        JUAN CARLOS
Primer Apellido:                                   PÉREZ
Segundo Apellido:                                  GARZA
Fecha inicio de operaciones:                       01 DE ENERO DE 2015
Código Postal:64000Tipo de Vialidad: CALLE
Regímenes:
Régimen                                                     Fecha Inicio    Fecha Fin
Régimen de Sueldos y Salarios e Ingresos Asimilados a Salarios     01/01/2015
Régimen Simplificado de Confianza                                  01/01/2022
Obligaciones:
Pago definitivo mensual de ISR. Régimen de Arrendamiento.`;

const COMPANY = `Registro Federal de Contribuyentes
RFC:                         ACM010101AB1
Denominación/Razón Social:   ACME ETIQUETAS
Régimen Capital:             SOCIEDAD ANONIMA DE CAPITAL VARIABLE
Código Postal:66220Tipo de Vialidad: AVENIDA
Regímenes:
Régimen General de Ley Personas Morales     01/01/2001
Obligaciones:`;

describe("parseConstancia", () => {
  it("reads a person's RFC, full name, CP and every régimen", () => {
    expect(parseConstancia(PERSON)).toEqual({
      rfc: "PEGJ800101AB1",
      legalName: "JUAN CARLOS PÉREZ GARZA",
      zip: "64000",
      taxSystems: ["605", "626"],
    });
  });

  it("reads a company's razón social, not the obligations' régimenes", () => {
    expect(parseConstancia(COMPANY)).toEqual({
      rfc: "ACM010101AB1",
      legalName: "ACME ETIQUETAS",
      zip: "66220",
      taxSystems: ["601"],
    });
  });

  it("finds nothing in other PDFs", () => {
    expect(parseConstancia("Factura de luz\nTotal: $500")).toEqual({
      rfc: null,
      legalName: null,
      zip: null,
      taxSystems: [],
    });
    expect(looksLikeConstancia("Factura de luz")).toBe(false);
    expect(looksLikeConstancia(PERSON)).toBe(true);
  });
});

describe("layoutText", () => {
  it("joins a baseline left to right, with wide gaps as columns", () => {
    const item = (str: string, x: number, y: number, width: number) => ({
      str,
      transform: [1, 0, 0, 1, x, y],
      width,
    });
    expect(
      layoutText([
        [
          item("GARZA", 200, 700, 40),
          item("Segundo Apellido:", 20, 700.5, 90),
          item("RFC:", 20, 720, 20),
          item("ABC", 42, 720, 20),
        ],
      ]),
    ).toBe("RFC: ABC\nSegundo Apellido:   GARZA");
  });
});
