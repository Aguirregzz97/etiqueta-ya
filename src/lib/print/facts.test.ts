import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import { printFacts, sheetsText } from "./facts";

const settings = {
  digital: DEFAULT_SETTINGS.digital,
  laser: DEFAULT_SETTINGS.laser,
};
const design = (format: string) => ({
  designFileId: "11111111-1111-4111-8111-111111111111",
  fileName: `logo.${format}`,
  format,
});
const digital = (over: Record<string, unknown> = {}) => ({
  orderId: "o1",
  position: 0,
  kind: "digital-label",
  printSpec: null,
  quantity: 1,
  config: {
    material: "bopp-white",
    laminate: "matte",
    shape: "rounded",
    widthIn: 3,
    heightIn: 2,
    unit: "in",
    labels: 500,
    design: design("pdf"),
    ...over,
  },
});
const laser = (over: Record<string, unknown> = {}, quantity = 1) => ({
  orderId: "o1",
  position: 1,
  kind: "laser-label",
  printSpec: null,
  quantity,
  config: {
    formatId: "30",
    print: "bw",
    fit: "contain",
    labels: 300,
    design: design("png"),
    ...over,
  },
});

describe("printFacts", () => {
  it("is null for catalog lines and configs that don't parse", () => {
    expect(printFacts({ ...digital(), kind: "catalog" }, settings)).toBeNull();
    expect(
      printFacts({ ...digital(), config: { nope: 1 } }, settings),
    ).toBeNull();
  });

  it("gives a digital line its sheets, material and planilla + cut files", () => {
    const f = printFacts(digital(), settings);
    expect(f).toMatchObject({
      kind: "digital",
      ok: true,
      material: "BOPP blanco",
      laminate: "Laminado mate",
    });
    if (!f?.ok || f.kind !== "digital")
      throw new Error("expected digital facts");
    expect(f.sheets).toBeGreaterThan(0);
    expect(f.perSheet).toBeGreaterThan(0);
    expect(f.files.map((x) => [x.label, x.path, x.primary])).toEqual([
      ["Planilla (PDF)", "/api/admin/pedidos/o1/lineas/0/planilla.pdf", true],
      ["Corte (PLT)", "/api/admin/pedidos/o1/lineas/0/corte.plt", false],
    ]);
    // Seeded without a frozen spec, like orders from before it.
    expect(f.notices).toContainEqual({
      tone: "info",
      text: "Pedido anterior a guardar la planilla: usa los ajustes actuales.",
    });
  });

  it("gives a laser line its sheets, B/N and the sheet file", () => {
    const f = printFacts(laser({}, 2), settings);
    if (!f?.ok || f.kind !== "laser") throw new Error("expected laser facts");
    expect(f).toMatchObject({ perSheet: 30, print: "bw", quantity: 2 });
    expect(f.sheets).toBe(Math.max(settings.laser.minSheets, 10));
    expect(f.files).toEqual([
      {
        label: "Hoja (PDF)",
        path: "/api/admin/pedidos/o1/lineas/1/hoja.pdf",
        primary: true,
      },
    ]);
    expect(sheetsText(f, "hoja", "hojas")).toBe(
      `${f.sheets * 2} hojas (2 × ${f.sheets})`,
    );
  });

  it("warns when a design must be placed by hand", () => {
    const f = printFacts(digital({ design: design("cdr") }), settings);
    expect(
      f?.notices.some(
        (n) => n.tone === "warn" && n.text.includes("(CDR) no se coloca solo"),
      ),
    ).toBe(true);
  });

  it("is not ok for a retired laser format", () => {
    expect(printFacts(laser({ formatId: "999" }), settings)).toEqual({
      kind: "laser",
      ok: false,
      notices: [
        {
          tone: "error",
          text: "Este formato ya no existe; prepara la hoja a mano.",
        },
      ],
    });
  });
});
