import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, type Settings } from "./schema";
import { diffSettings } from "./diff";

describe("diffSettings", () => {
  it("lists nothing for equal settings", () => {
    expect(
      diffSettings(DEFAULT_SETTINGS, structuredClone(DEFAULT_SETTINGS)),
    ).toEqual([]);
  });
  it("describes each changed field in Spanish", () => {
    const after: Settings = structuredClone(DEFAULT_SETTINGS);
    after.laser.utilidad = 0.1;
    after.digital.labelGapMm = 3;
    after.laser.formats["30"].marginTopIn = 0.45;
    expect(diffSettings(DEFAULT_SETTINGS, after)).toEqual([
      "Digital · separación entre etiquetas 2 mm → 3 mm",
      "Láser · utilidad 0 % → 10 %",
      "Láser · 30 por hoja · margen superior 0.5″ → 0.45″",
    ]);
  });
  it("describes a changed space next to the marks", () => {
    const after: Settings = structuredClone(DEFAULT_SETTINGS);
    after.digital.markClearanceMm = 8;
    expect(diffSettings(DEFAULT_SETTINGS, after)).toEqual([
      "Digital · espacio libre junto a las marcas 5 mm → 8 mm",
    ]);
  });
  it("describes the job charges, sheet costs, minimums and packs", () => {
    const after: Settings = structuredClone(DEFAULT_SETTINGS);
    after.digital.fixedMxn = 200;
    after.digital.minSheets = 5;
    after.laser.color.sheetUsd = 0.6;
    after.laser.bw.fixedMxn = 1250.5;
    after.laser.minSheets = 20;
    after.digital.waiveFixedFromMxn = 2000;
    after.laser.waiveFixedFromMxn = 0;
    after.tienda.hojasLaser.utilidad = 0.1;
    after.tienda.hojasLaser.sheetUsd = 0.4;
    after.tienda.hojasLaser.packSheets = 250;
    expect(diffSettings(DEFAULT_SETTINGS, after)).toEqual([
      "Digital · cargo por trabajo $150 MXN → $200 MXN",
      "Digital · sin cargo por trabajo desde $1,500 MXN → $2,000 MXN",
      "Digital · pedido mínimo 10 planillas → 5 planillas",
      "Láser · pedido mínimo 10 hojas → 20 hojas",
      "Láser · sin cargo por trabajo desde $1,500 MXN → $0 MXN",
      "Láser · blanco y negro · cargo por trabajo $150 MXN → $1,250.5 MXN",
      "Láser · a color · costo por hoja 0.55 USD → 0.6 USD",
      "Tienda · hojas · utilidad 0 % → 10 %",
      "Tienda · hojas · costo por hoja 0.39 USD → 0.4 USD",
      "Tienda · hojas · hojas por paquete 100 hojas → 250 hojas",
    ]);
  });
  it("describes a changed notify list", () => {
    const after: Settings = structuredClone(DEFAULT_SETTINGS);
    after.avisos.notifyEmails = ["a@x.com", "b@x.com"];
    expect(diffSettings(DEFAULT_SETTINGS, after)).toEqual([
      "Avisos · correos ninguno → a@x.com, b@x.com",
    ]);
  });
});
