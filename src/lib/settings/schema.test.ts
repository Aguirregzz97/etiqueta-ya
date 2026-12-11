import { describe, expect, it } from "vitest";
import { PRINTABLE_IN, SHEET_IN } from "@/lib/configurator/sheet-layout";
import { LASER_FORMATS } from "@/lib/laser/formats";
import {
  storedSettings,
  DEFAULT_SETTINGS,
  MAX_NOTIFY_EMAILS,
  parseStoredSettings,
  readStoredSettings,
  validateSettings,
  type Settings,
} from "./schema";

const clone = (s: Settings): Settings => structuredClone(s);

describe("DEFAULT_SETTINGS", () => {
  it("holds today's values", () => {
    expect(DEFAULT_SETTINGS.digital.utilidad).toBe(0.34);
    expect(DEFAULT_SETTINGS.digital.comision).toBe(0.08);
    expect(DEFAULT_SETTINGS.digital.labelGapMm).toBe(2);
    expect(
      SHEET_IN.width - 2 * DEFAULT_SETTINGS.digital.sheetMarginXIn,
    ).toBeCloseTo(PRINTABLE_IN.width, 9);
    expect(
      SHEET_IN.height - 2 * DEFAULT_SETTINGS.digital.sheetMarginYIn,
    ).toBeCloseTo(PRINTABLE_IN.height, 9);
    expect(DEFAULT_SETTINGS.digital).toMatchObject({
      fixedMxn: 150,
      minSheets: 10,
    });
    expect(DEFAULT_SETTINGS.laser).toMatchObject({
      utilidad: 0,
      comision: 0.08,
      minSheets: 10,
      bw: { fixedMxn: 150, sheetUsd: 0.39 },
      color: { fixedMxn: 150, sheetUsd: 0.55 },
    });
    expect(DEFAULT_SETTINGS.tienda).toEqual({
      hojasLaser: {
        utilidad: 0,
        comision: 0.08,
        sheetUsd: 0.39,
        packSheets: 100,
      },
    });
    expect(DEFAULT_SETTINGS.digital.waiveFixedFromMxn).toBe(1500);
    expect(DEFAULT_SETTINGS.laser.waiveFixedFromMxn).toBe(1500);
    for (const f of LASER_FORMATS) {
      expect(DEFAULT_SETTINGS.laser.formats[f.id]).toEqual({
        marginTopIn: f.marginTopIn,
        marginLeftIn: f.marginLeftIn,
        gapXIn: f.gapXIn,
        gapYIn: f.gapYIn,
      });
    }
  });
  it("is valid", () => {
    expect(validateSettings(DEFAULT_SETTINGS)).toEqual({
      ok: true,
      settings: DEFAULT_SETTINGS,
    });
  });
});

describe("validateSettings", () => {
  it("rejects percentages out of range and sums of 100 % or more", () => {
    const s = clone(DEFAULT_SETTINGS);
    s.digital.utilidad = 0.95;
    s.tienda.hojasLaser = {
      ...s.tienda.hojasLaser,
      utilidad: 0.5,
      comision: 0.5,
    };
    s.digital.waiveFixedFromMxn = -1;
    const r = validateSettings(s);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors["digital.utilidad"]).toBe("Debe estar entre 0 % y 90 %.");
    expect(r.errors["tienda.hojasLaser.comision"]).toBe(
      "Utilidad y comisión deben sumar menos de 100 %.",
    );
    expect(r.errors["digital.waiveFixedFromMxn"]).toBe(
      "Debe estar entre $0 y $100,000.",
    );
  });
  it("rejects negative lengths and huge digital margins", () => {
    const s = clone(DEFAULT_SETTINGS);
    s.digital.labelGapMm = -1;
    s.digital.sheetMarginXIn = 5.5;
    const r = validateSettings(s);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors["digital.labelGapMm"]).toBe("Debe estar entre 0 y 25 mm.");
    expect(r.errors["digital.sheetMarginXIn"]).toBe(
      "Debe ser menor a la mitad de la hoja.",
    );
  });
  it("rejects a laser layout that leaves the letter sheet", () => {
    const s = clone(DEFAULT_SETTINGS);
    s.laser.formats["30"].gapXIn = 1;
    s.laser.formats["80"].marginTopIn = 2;
    const r = validateSettings(s);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors["laser.formats.30.gapXIn"]).toBe(
      "Las etiquetas se salen de la hoja a lo ancho.",
    );
    expect(r.errors["laser.formats.80.marginTopIn"]).toBe(
      "Las etiquetas se salen de la hoja a lo alto.",
    );
  });
  it("blames the margin, not an irrelevant gap, on a 1x1 format", () => {
    const s = clone(DEFAULT_SETTINGS);
    s.laser.formats["1"].gapXIn = 1;
    s.laser.formats["1"].marginLeftIn = 8;
    const r = validateSettings(s);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors["laser.formats.1.marginLeftIn"]).toBe(
      "Las etiquetas se salen de la hoja a lo ancho.",
    );
    expect(r.errors["laser.formats.1.gapXIn"]).toBeUndefined();
  });
  it("strips unknown fields", () => {
    const r = validateSettings({ ...DEFAULT_SETTINGS, extra: 1 });
    expect(r.ok && "extra" in r.settings).toBe(false);
  });
});

describe("parseStoredSettings", () => {
  it("fills missing fields from the defaults", () => {
    const stored = { digital: { utilidad: 0.3 } };
    const s = parseStoredSettings(stored);
    expect(s.digital.utilidad).toBe(0.3);
    expect(s.digital.comision).toBe(0.08);
    expect(s.laser).toEqual(DEFAULT_SETTINGS.laser);
  });
  it("falls back to the defaults for invalid data", () => {
    expect(parseStoredSettings({ digital: { utilidad: 5 } })).toEqual(
      DEFAULT_SETTINGS,
    );
    expect(parseStoredSettings("junk")).toEqual(DEFAULT_SETTINGS);
  });
});

describe("laser overflow errors", () => {
  it("mark the margin the owner raised, even with a saved non-default gap", () => {
    const s = structuredClone(DEFAULT_SETTINGS);
    s.laser.formats["30"].gapXIn = 0.15;
    s.laser.formats["30"].marginLeftIn = 1;
    const r = validateSettings(s);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors["laser.formats.30.marginLeftIn"]).toBe(
      "Las etiquetas se salen de la hoja a lo ancho.",
    );
  });
});

describe("readStoredSettings", () => {
  it("returns null instead of the defaults for data today's rules reject", () => {
    expect(readStoredSettings({ laser: { utilidad: 0.95 } })).toBeNull();
    expect(readStoredSettings("junk")).toBeNull();
    expect(
      readStoredSettings({ laser: { utilidad: 0.12 } })?.laser.utilidad,
    ).toBe(0.12);
  });
});

describe("avisos.notifyEmails", () => {
  const withEmails = (notifyEmails: unknown) => ({
    ...DEFAULT_SETTINGS,
    avisos: { notifyEmails },
  });
  it("trims and lowercases valid addresses", () => {
    const r = validateSettings(withEmails([" Ventas@Shop.MX ", "b@x.com"]));
    expect(r.ok && r.settings.avisos.notifyEmails).toEqual([
      "ventas@shop.mx",
      "b@x.com",
    ]);
  });
  it("marks invalid, blank and repeated addresses by position", () => {
    const r = validateSettings(withEmails(["nope", "", "a@x.com", "A@x.com"]));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors["avisos.notifyEmails.0"]).toBe("Escribe un correo válido.");
    expect(r.errors["avisos.notifyEmails.1"]).toBe(
      "Escribe un correo o quita la fila.",
    );
    expect(r.errors["avisos.notifyEmails.2"]).toBeUndefined();
    expect(r.errors["avisos.notifyEmails.3"]).toBe(
      "Este correo ya está en la lista.",
    );
  });
  it(`allows at most ${MAX_NOTIFY_EMAILS}`, () => {
    const many = Array.from(
      { length: MAX_NOTIFY_EMAILS + 1 },
      (_, i) => `a${i}@x.com`,
    );
    const r = validateSettings(withEmails(many));
    expect(r.ok === false && r.errors["avisos.notifyEmails"]).toBe(
      `Máximo ${MAX_NOTIFY_EMAILS} correos.`,
    );
  });
  it("defaults to an empty list for versions saved before Avisos", () => {
    const stored = { ...DEFAULT_SETTINGS } as Partial<typeof DEFAULT_SETTINGS>;
    delete stored.avisos;
    expect(readStoredSettings(stored)?.avisos.notifyEmails).toEqual([]);
  });
  it("takes a stored list as is, not merged into the default", () => {
    expect(
      readStoredSettings(withEmails(["a@x.com"]))?.avisos.notifyEmails,
    ).toEqual(["a@x.com"]);
  });
});

describe("readStoredSettings over a base", () => {
  it("fills fields an older version lacks from the base", () => {
    const today = structuredClone(DEFAULT_SETTINGS);
    today.laser.bw.fixedMxn = 250;
    today.tienda.hojasLaser.packSheets = 50;
    // A version saved before the job charge and pack size existed.
    const old = {
      laser: { utilidad: 0.05, comision: 0.08 },
      tienda: { utilidad: 0, comision: 0.08 },
    };
    const restored = readStoredSettings(old, today);
    expect(restored?.laser.utilidad).toBe(0.05);
    expect(restored?.laser.bw.fixedMxn).toBe(250);
    expect(restored?.tienda.hojasLaser.packSheets).toBe(50);
    expect(readStoredSettings(old)?.laser.bw.fixedMxn).toBe(150);
  });
});

it("takes the job charge in pesos and centavos only", () => {
  const s = structuredClone(DEFAULT_SETTINGS);
  s.laser.bw.fixedMxn = 150.555;
  const r = validateSettings(s);
  expect(r.ok).toBe(false);
  if (!r.ok) {
    expect(r.errors["laser.bw.fixedMxn"]).toBe("Usa como máximo 2 decimales.");
  }
  s.laser.bw.fixedMxn = 150.55;
  expect(validateSettings(s).ok).toBe(true);
});

describe("envio settings", () => {
  const at = (envio: Partial<typeof DEFAULT_SETTINGS.envio>) =>
    validateSettings({
      ...DEFAULT_SETTINGS,
      envio: { ...DEFAULT_SETTINGS.envio, ...envio },
    });

  it("defaults to live quotes + $30 with Estafeta", () => {
    expect(DEFAULT_SETTINGS.envio).toMatchObject({
      extraMxn: 30,
      carriers: ["estafeta"],
      branchDropOff: false,
    });
  });

  it("accepts 0 to 10,000 with centavos, refuses the rest", () => {
    for (const key of ["extraMxn"] as const) {
      expect(at({ [key]: 0 }).ok).toBe(true);
      expect(at({ [key]: 99.5 }).ok).toBe(true);
      expect(at({ [key]: 10_000 }).ok).toBe(true);
      for (const bad of [-1, 10_000.01, 1.234]) {
        const r = at({ [key]: bad });
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.errors[`envio.${key}`]).toBeTruthy();
      }
    }
  });

  it("needs a 5-digit origin postal code (no carrier list falls back to Estafeta)", () => {
    const none = at({ carriers: [] });
    expect(none.ok && none.settings.envio.carriers).toEqual(["estafeta"]);
    const cp = at({ originPostalCode: "640" });
    expect(!cp.ok && cp.errors["envio.originPostalCode"]).toBeTruthy();
  });

  it("refuses a bigger box that takes less than a smaller one", () => {
    const b = DEFAULT_SETTINGS.envio.boxes;
    const r = at({ boxes: { ...b, large: { ...b.large, maxKg: 2 } } });
    expect(!r.ok && r.errors["envio.boxes.large.maxKg"]).toBeTruthy();
  });

  it("reads a version saved with the old flat price, which is gone", () => {
    const s = readStoredSettings({ envio: { flatMxn: 180 } });
    expect(s?.envio).toEqual(DEFAULT_SETTINGS.envio);
  });
});

describe("digital bleed", () => {
  const at = (bleedMm: number, labelGapMm = 2) =>
    validateSettings({
      ...DEFAULT_SETTINGS,
      digital: { ...DEFAULT_SETTINGS.digital, bleedMm, labelGapMm },
    });
  it("defaults to 1 mm", () => {
    expect(DEFAULT_SETTINGS.digital.bleedMm).toBe(1);
  });
  it("allows up to half the gap between labels", () => {
    expect(at(0).ok).toBe(true);
    expect(at(1).ok).toBe(true);
    const over = at(1.1);
    expect(over.ok).toBe(false);
    if (!over.ok) expect(over.errors["digital.bleedMm"]).toMatch(/mitad/);
    expect(at(1.5, 3).ok).toBe(true);
  });
});

describe("settings saved before the bleed", () => {
  it("stay valid with a narrow gap: the bleed fits it", () => {
    const { bleedMm: _drop, ...digital } = DEFAULT_SETTINGS.digital;
    void _drop;
    const read = readStoredSettings({
      ...DEFAULT_SETTINGS,
      digital: { ...digital, labelGapMm: 1.5 },
    });
    expect(read?.digital.bleedMm).toBe(0.75);
  });
  it("keep the 1 mm default with the usual 2 mm gap", () => {
    const { bleedMm: _drop, ...digital } = DEFAULT_SETTINGS.digital;
    void _drop;
    expect(
      readStoredSettings({ ...DEFAULT_SETTINGS, digital })?.digital.bleedMm,
    ).toBe(1);
  });
});

describe("Tienda per product", () => {
  it("reads an old flat Tienda into the sheets section", () => {
    const s = readStoredSettings({
      tienda: {
        utilidad: 0.2,
        comision: 0.05,
        laserSheetUsd: 0.5,
        laserPackSheets: 50,
      },
    });
    expect(s?.tienda.hojasLaser).toEqual({
      utilidad: 0.2,
      comision: 0.05,
      sheetUsd: 0.5,
      packSheets: 50,
    });
  });
  it("keeps a saved sheets section as is", () => {
    const s = readStoredSettings({
      tienda: {
        hojasLaser: {
          utilidad: 0.1,
          comision: 0,
          sheetUsd: 0.3,
          packSheets: 25,
        },
      },
    });
    expect(s?.tienda.hojasLaser.packSheets).toBe(25);
  });
});

describe("storedSettings", () => {
  it("keeps the old flat Tienda fields for a rollback, and reads back the same", () => {
    const s = structuredClone(DEFAULT_SETTINGS);
    s.tienda.hojasLaser = {
      utilidad: 0.1,
      comision: 0.05,
      sheetUsd: 0.45,
      packSheets: 50,
    };
    const stored = storedSettings(s) as { tienda: Record<string, unknown> };
    expect(stored.tienda).toMatchObject({
      utilidad: 0.1,
      comision: 0.05,
      laserSheetUsd: 0.45,
      laserPackSheets: 50,
    });
    expect(readStoredSettings(stored)?.tienda).toEqual(s.tienda);
  });
});

describe("carriers", () => {
  it("offers only Estafeta, even for versions saved with more", () => {
    const s = readStoredSettings({
      envio: { carriers: ["estafeta", "dhl", "fedex", "paquetexpress"] },
    });
    expect(s?.envio.carriers).toEqual(["estafeta"]);
    expect(
      readStoredSettings({ envio: { carriers: ["dhl"] } })?.envio.carriers,
    ).toEqual(["estafeta"]);
  });
});
