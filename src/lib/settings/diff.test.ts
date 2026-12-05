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
  it("describes a changed notify list", () => {
    const after: Settings = structuredClone(DEFAULT_SETTINGS);
    after.avisos.notifyEmails = ["a@x.com", "b@x.com"];
    expect(diffSettings(DEFAULT_SETTINGS, after)).toEqual([
      "Avisos · correos ninguno → a@x.com, b@x.com",
    ]);
  });
});
