import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "@/lib/configurator/options";
import { laserFormats } from "@/lib/laser/formats";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import {
  adjustName,
  buildDigitalSampleFiles,
  buildLaserSampleFiles,
} from "./sample";
import {
  SampleError,
  digitalSampleFacts,
  digitalSampleName,
  laserSampleNotices,
} from "./sample-facts";

// 1×1 red PNG.
const PNG = new Uint8Array(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==",
    "base64",
  ),
);
const { digital, laser } = DEFAULT_SETTINGS;
const config = { ...DEFAULT_CONFIG, shape: "rounded" as const, labels: 500 };

describe("digital sample", () => {
  it("names the files by size and shape", () => {
    expect(digitalSampleName(config)).toBe("Prueba 3x2 in Redondeada");
    expect(
      digitalSampleName({ shape: "circle", widthIn: 2, heightIn: 2 }),
    ).toBe("Prueba 2 in Círculo");
  });

  it("builds the planilla PDF and the cut file with today's settings", async () => {
    const files = await buildDigitalSampleFiles({
      config,
      digital,
      design: { format: "png", bytes: PNG },
    });
    expect(files.map((f) => [f.label, f.fileName])).toEqual([
      ["Planilla (PDF)", "Prueba 3x2 in Redondeada.pdf"],
      ["Corte (PLT)", "Prueba 3x2 in Redondeada.plt"],
    ]);
    const pdf = await PDFDocument.load(files[0].data as Uint8Array);
    expect(pdf.getPageCount()).toBe(1);
    expect(String(files[1].data)).toMatch(/^CR;NAMEPrueba 3x2 in Redondeada/);
  });

  it("lists the sheets and warns about designs it can't place", () => {
    const facts = digitalSampleFacts(config, digital, {
      format: "cdr",
      readable: false,
    });
    expect(facts.layout.perSheet).toBeGreaterThan(0);
    expect(facts.layout.sheets).toBe(
      Math.max(digital.minSheets, Math.ceil(500 / facts.layout.perSheet)),
    );
    expect(facts.notices.map((n) => n.tone)).toEqual(["warn"]);
    expect(
      digitalSampleFacts(config, digital, { format: "png", readable: true })
        .notices,
    ).toEqual([]);
  });

  it("warns when the preview couldn't read a PDF or AI", () => {
    const [notice] = digitalSampleFacts(config, digital, {
      format: "ai",
      readable: false,
    }).notices;
    expect(notice.tone).toBe("warn");
    expect(notice.text).toMatch(/^No pudimos leer este diseño/);
  });

  it("fails instead of drawing placeholders for a PDF it can't embed", async () => {
    await expect(
      buildDigitalSampleFiles({
        config,
        digital,
        design: { format: "pdf", bytes: new TextEncoder().encode("not a pdf") },
      }),
    ).rejects.toBeInstanceOf(SampleError);
  });

  it("blocks a size that doesn't fit the planilla", () => {
    const facts = digitalSampleFacts(
      { ...config, widthIn: 20, heightIn: 20 },
      digital,
      { format: "png", readable: true },
    );
    expect(facts.notices.map((n) => n.tone)).toEqual(["error"]);
  });
});

describe("laser sample", () => {
  const format = laserFormats(laser).find((f) => f.id === "30")!;

  it("builds one letter sheet named by format and print", async () => {
    const files = await buildLaserSampleFiles({
      format,
      fit: "contain",
      print: "bw",
      design: { format: "png", bytes: PNG },
    });
    expect(files.map((f) => f.fileName)).toEqual(["Prueba 30 por hoja BN.pdf"]);
    const pdf = await PDFDocument.load(files[0].data as Uint8Array);
    expect(pdf.getPage(0).getSize()).toEqual({ width: 612, height: 792 });
  });

  it("names a corrected sheet by its moves and bleed", async () => {
    expect(adjustName({ offsetXMm: 0, offsetYMm: 0, bleedMm: 0 })).toBe("");
    expect(
      adjustName({ offsetXMm: 0.5, offsetYMm: -0.25, bleedMm: 0.75 }),
    ).toBe(" ajuste X+0.5 Y-0.25 S0.75");
    const files = await buildLaserSampleFiles({
      format,
      fit: "cover",
      print: "color",
      design: { format: "png", bytes: PNG },
      adjust: { offsetXMm: 0, offsetYMm: 1, bleedMm: 0 },
    });
    expect(files[0].fileName).toBe("Prueba 30 por hoja Color ajuste Y+1.pdf");
  });

  it("warns only about designs it can't place", () => {
    expect(laserSampleNotices({ format: "png", readable: true })).toEqual([]);
    expect(
      laserSampleNotices({ format: "png", readable: false }).map((n) => n.tone),
    ).toEqual(["warn"]);
  });
});
