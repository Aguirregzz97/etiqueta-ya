// The share image of a page (WhatsApp, Facebook, X): the brand blue card
// with the page's title, its one-liner and a simple drawing. Rendered by
// next/og (Satori): flexbox divs only, every multi-child div display:flex.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const OG_SIZE = { width: 1200, height: 630 };

export type OgArt =
  "home" | "planilla" | "sheet" | "roll" | "printer" | "software" | "ribbon";

const BLUE = "#13316d";
const ACCENT = "#a1c1e8";
const INK = "#101621";
const LABEL = "#d5e0f2";
const LINE = "#8aa0cc";

function Planilla({ scale = 1 }: { scale?: number }) {
  const colors = [
    "#13316d",
    "#f59e0b",
    "#10b981",
    "#ef4444",
    "#8b5cf6",
    "#2ebbe8",
    "#0b3d91",
    "#f97316",
  ];
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        width: 236 * scale,
        padding: 14 * scale,
        gap: 12 * scale,
        background: "#ffffff",
        borderRadius: 8,
        border: "2px solid #e0e5ed",
      }}
    >
      {colors.map((c) => (
        <div
          key={c}
          style={{
            width: 95 * scale,
            height: 62 * scale,
            borderRadius: 16 * scale,
            background: c,
            border: `3px dashed ${ACCENT}`,
          }}
        />
      ))}
    </div>
  );
}

function Sheet({ scale = 1 }: { scale?: number }) {
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        width: 232 * scale,
        padding: 12 * scale,
        gap: 6 * scale,
        background: "#ffffff",
        borderRadius: 6,
        border: "2px solid #e0e5ed",
      }}
    >
      {Array.from({ length: 30 }, (_, i) => (
        <div
          key={i}
          style={{
            width: 63 * scale,
            height: 28 * scale,
            borderRadius: 4,
            background: LABEL,
            border: `2px solid ${LINE}`,
          }}
        />
      ))}
    </div>
  );
}

function Roll() {
  return (
    <div style={{ display: "flex", alignItems: "center" }}>
      <div
        style={{
          display: "flex",
          width: 170,
          height: 170,
          borderRadius: 85,
          background: "#ffffff",
          border: "3px solid #e0e5ed",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            width: 54,
            height: 54,
            borderRadius: 27,
            background: "#e5e7eb",
          }}
        />
      </div>
      <div
        style={{
          display: "flex",
          gap: 8,
          padding: 8,
          background: "#ffffff",
          border: "3px solid #e0e5ed",
        }}
      >
        <div
          style={{
            width: 90,
            height: 120,
            borderRadius: 10,
            background: LABEL,
            border: `3px solid ${LINE}`,
          }}
        />
        <div
          style={{
            width: 90,
            height: 120,
            borderRadius: 10,
            background: LABEL,
            border: `3px solid ${LINE}`,
          }}
        />
      </div>
    </div>
  );
}

function Printer() {
  return (
    <div
      style={{ display: "flex", flexDirection: "column", alignItems: "center" }}
    >
      <div
        style={{
          display: "flex",
          width: 300,
          height: 190,
          borderRadius: 40,
          background: "#ffffff",
          border: "4px solid #e0e5ed",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            width: 90,
            height: 90,
            borderRadius: 45,
            background: LABEL,
            border: `4px solid ${LINE}`,
          }}
        />
      </div>
      <div
        style={{
          display: "flex",
          width: 150,
          height: 90,
          marginTop: -10,
          background: "#ffffff",
          border: `4px solid ${BLUE}`,
          borderRadius: 8,
          alignItems: "center",
          justifyContent: "center",
          gap: 4,
        }}
      >
        {[6, 3, 3, 6, 3, 6, 3, 3, 6, 3].map((w, i) => (
          <div key={i} style={{ width: w, height: 50, background: INK }} />
        ))}
      </div>
    </div>
  );
}

function Software() {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: 320,
        height: 230,
        background: "#ffffff",
        borderRadius: 14,
        border: "3px solid #e0e5ed",
      }}
    >
      <div
        style={{
          display: "flex",
          gap: 8,
          padding: 12,
          borderBottom: "3px solid #e0e5ed",
        }}
      >
        <div
          style={{ width: 14, height: 14, borderRadius: 7, background: BLUE }}
        />
        <div
          style={{ width: 14, height: 14, borderRadius: 7, background: ACCENT }}
        />
      </div>
      <div
        style={{
          display: "flex",
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          gap: 5,
        }}
      >
        {[8, 4, 4, 8, 4, 8, 4, 4, 8, 4, 8, 4].map((w, i) => (
          <div key={i} style={{ width: w, height: 90, background: INK }} />
        ))}
      </div>
    </div>
  );
}

function Ribbon() {
  const spool = (
    <div
      style={{
        display: "flex",
        width: 150,
        height: 150,
        borderRadius: 75,
        background: "#ffffff",
        border: "3px solid #e0e5ed",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{ width: 100, height: 100, borderRadius: 50, background: INK }}
      />
    </div>
  );
  return (
    <div style={{ display: "flex", alignItems: "center" }}>
      {spool}
      <div style={{ width: 60, height: 26, background: INK }} />
      {spool}
    </div>
  );
}

function Art({ art }: { art: OgArt }) {
  switch (art) {
    case "home":
      return (
        <div style={{ display: "flex", gap: 20, alignItems: "center" }}>
          <Planilla scale={0.85} />
          <Sheet scale={0.85} />
        </div>
      );
    case "planilla":
      return <Planilla scale={1.4} />;
    case "sheet":
      return <Sheet scale={1.4} />;
    case "roll":
      return <Roll />;
    case "printer":
      return <Printer />;
    case "software":
      return <Software />;
    case "ribbon":
      return <Ribbon />;
  }
}

/** The logo for a dark background (white + light blue), as a data URI. */
async function logoDataUri() {
  const svg = await readFile(
    join(process.cwd(), "public/brand/etiquetaya-logo-dark.svg"),
  );
  return `data:image/svg+xml;base64,${svg.toString("base64")}`;
}

/** Archivo, the site's typeface (SIL OFL, see fonts/OFL.txt), as WOFF. */
async function archivo() {
  const file = (weight: 400 | 700 | 800) =>
    readFile(
      join(
        process.cwd(),
        "src/lib/og/fonts",
        `archivo-latin-${weight}-normal.woff`,
      ),
    );
  const [regular, bold, extraBold] = await Promise.all([
    file(400),
    file(700),
    file(800),
  ]);
  return [
    {
      name: "Archivo",
      data: regular,
      weight: 400 as const,
      style: "normal" as const,
    },
    {
      name: "Archivo",
      data: bold,
      weight: 700 as const,
      style: "normal" as const,
    },
    {
      name: "Archivo",
      data: extraBold,
      weight: 800 as const,
      style: "normal" as const,
    },
  ];
}

export async function ogCard({
  title,
  subtitle,
  art,
}: {
  title: string;
  subtitle: string;
  art: OgArt;
}): Promise<ImageResponse> {
  const [fonts, logo] = await Promise.all([archivo(), logoDataUri()]);
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        background: BLUE,
        color: "#ffffff",
        fontFamily: "Archivo",
        borderBottom: `14px solid ${ACCENT}`,
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: 640,
          padding: "64px 0 56px 72px",
        }}
      >
        {/* The logo, light version for the navy card (SVG, read at build). */}
        {/* eslint-disable-next-line @next/next/no-img-element -- next/og renders plain <img> */}
        <img src={logo} alt="EtiquetaYa" height={44} width={286} />

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div
            style={{
              display: "flex",
              fontSize: title.length > 24 ? 64 : 76,
              fontWeight: 800,
              lineHeight: 1.05,
              letterSpacing: -1,
            }}
          >
            {title}
          </div>
          <div
            style={{
              display: "flex",
              // Long one-liners (four lines at 30 px) get a smaller size.
              fontSize: subtitle.length > 100 ? 26 : 30,
              lineHeight: 1.3,
              opacity: 0.92,
              maxHeight: 140,
              overflow: "hidden",
            }}
          >
            {subtitle}
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 24, opacity: 0.9 }}>
          Impresas en Monterrey · Envíos a todo México
        </div>
      </div>
      <div
        style={{
          display: "flex",
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          padding: 40,
        }}
      >
        <Art art={art} />
      </div>
    </div>,
    { ...OG_SIZE, fonts },
  );
}
