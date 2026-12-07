import { describe, expect, it } from "vitest";
import { pltName, writePlt } from "./plt";

const square: [number, number][] = [
  [100, 100],
  [200, 100],
  [200, 200],
  [100, 200],
  [100, 100],
];

describe("writePlt", () => {
  const plt = writePlt("EY-1042-1 Etiquetas", [square, square]);

  it("starts with the AIDCut header and 1025 spaces", () => {
    const header = plt.slice(0, plt.indexOf("IN;"));
    expect(header.trimEnd()).toBe(
      `CR;NAMEEY-1042-1 EtiquetasCut.plt;SIZE${plt.length - 7}Bytes;COR15;SC1;MN4;MK1;MR1;TB25;16472,10376,400,400;CT1;`,
    );
    expect(header.length - header.trimEnd().length).toBe(1025);
  });

  it("cuts each outline from its first point and back", () => {
    const body = plt.slice(plt.indexOf("IN;"));
    expect(body).toBe(
      "IN;PA;" +
        "PU100,100;PD100,100;PD200,100;PD200,200;PD100,200;PD100,100;PU100,100;".repeat(
          2,
        ) +
        "PU16472,0;!PG;END;",
    );
  });

  it("counts every coordinate, the final PU included", () => {
    const count = (plt.match(/P[UD]-?\d+,-?\d+/g) ?? []).length;
    expect(plt).toContain(`COR${count};`);
    expect(count).toBe(15);
  });

  it("has no line breaks", () => {
    expect(plt).not.toMatch(/[\r\n]/);
  });
});

describe("pltName", () => {
  it("keeps names plain ASCII without separators", () => {
    expect(pltName("EY-7 Piñata; edición")).toBe("EY-7 Pinata edicion");
  });
});
