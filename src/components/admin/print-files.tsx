import {
  DownloadIcon,
  FileImageIcon,
  PrinterIcon,
  ScissorsIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import { digitalLabelKind } from "@/lib/cart/kinds/digital-label";
import { LASER_PRINT_TEXT, laserLabelKind } from "@/lib/cart/kinds/laser-label";
import type { DesignFormat } from "@/lib/design-file/types";
import { laserFormats, type LaserFormatId } from "@/lib/laser/formats";
import type { LaserPrint } from "@/lib/laser/pricing";
import { printFacts, sheetsText } from "@/lib/print/facts";
import type { SavedVersion } from "@/lib/print/adjustments";
import { digitalForLine, laserForLine } from "@/lib/print/print-spec";
import type { DigitalSettings, LaserSettings } from "@/lib/settings/schema";
import { cn } from "@/lib/utils";
import { PlanillaVersions } from "./planilla-adjust/planilla-versions";
import { SheetVersions } from "./sheet-adjust/sheet-versions";

/** Lines whose work this block lays out (the rest keep a plain design link). */
export function hasPrintWork(kind: string): boolean {
  return kind === "digital-label" || kind === "laser-label";
}

/**
 * The work order of a custom label line: what to print at a glance (how
 * many sheets, B/N or color, the material), then the customer's design and
 * the print files side by side, then warnings. Nothing for other lines.
 */
export function PrintFiles({
  orderId,
  position,
  kind,
  config,
  printSpec,
  quantity,
  designFileId,
  digital,
  laser,
  sheetVersions = [],
}: {
  orderId: string;
  position: number;
  kind: string;
  /**
   * The line's quantity: 1 for custom labels, but lines saved before that
   * cap kept theirs and were paid for that many times over.
   */
  quantity: number;
  /** The line's frozen config (undefined when it couldn't be loaded). */
  config: unknown;
  /** The sheet settings it was priced with (older lines: none). */
  printSpec: unknown;
  /** The customer's uploaded design, when the line has one. */
  designFileId: string | null;
  digital: DigitalSettings;
  laser: LaserSettings;
  /** Staff's saved corrections of the sheet or planilla, oldest first. */
  sheetVersions?: SavedVersion[];
}) {
  if (!hasPrintWork(kind)) return null;
  const testId = `print-files-${position}`;
  // A digital line prints its newest planilla version (when staff saved one).
  const newestPlanilla = sheetVersions.findLast((v) => v.gapMm !== null);
  const facts = printFacts(
    {
      orderId,
      position,
      kind,
      config,
      printSpec,
      quantity,
      planilla:
        kind === "digital-label" && newestPlanilla?.gapMm != null
          ? {
              version: newestPlanilla.version,
              adjust: {
                gapMm: newestPlanilla.gapMm,
                bleedMm: newestPlanilla.bleedMm,
              },
            }
          : null,
    },
    { digital, laser },
  );
  const design = designOf(designFileId, designRefOf(kind, config));
  if (!facts) return <Work testId={testId} design={design} />;
  const notices = facts.notices.map((n) => (
    <Notice key={n.text} tone={n.tone === "info" ? undefined : n.tone}>
      {n.text}
    </Notice>
  ));
  if (!facts.ok) {
    return (
      <Work testId={testId} design={design}>
        {notices}
      </Work>
    );
  }
  const files = facts.files.map((f) => (
    <FileButton key={f.path} href={f.path} primary={f.primary}>
      {f.label === "Corte (PLT)" ? (
        <ScissorsIcon aria-hidden />
      ) : (
        <DownloadIcon aria-hidden />
      )}
      {f.label}
    </FileButton>
  ));
  return (
    <Work
      testId={testId}
      facts={
        facts.kind === "digital" ? (
          <>
            <SheetsFact
              facts={facts}
              word="planilla"
              detail={`${facts.perSheet} por planilla${facts.version ? ` · Ajuste ${facts.version}` : ""}`}
            />
            <ColorFact print="color" />
            <Fact
              label="Material"
              value={facts.material}
              detail={facts.laminate}
            />
          </>
        ) : (
          <>
            <SheetsFact facts={facts} word="hoja" />
            <ColorFact print={facts.print} />
            <Fact label="Formato" value={`${facts.perSheet} por hoja`} />
          </>
        )
      }
      design={design}
      files={
        <>
          {facts.kind === "laser" ? (
            <LaserSheet
              orderId={orderId}
              position={position}
              path={facts.files[0].path}
              config={config}
              printSpec={printSpec}
              laser={laser}
              designFileId={designFileId}
              versions={sheetVersions.filter((v) => v.gapMm === null)}
              fallback={files}
            />
          ) : (
            <DigitalPlanilla
              orderId={orderId}
              position={position}
              pdfPath={facts.files[0].path}
              pltPath={facts.files[1].path}
              config={config}
              printSpec={printSpec}
              digital={digital}
              designFileId={designFileId}
              versions={sheetVersions}
              fallback={files}
            />
          )}
          {facts.kind === "laser" ? (
            <p className="text-muted-foreground text-xs">
              Imprime al 100 % (tamaño real), sin ajustar a la página.
            </p>
          ) : null}
        </>
      }
    >
      {notices.length ? notices : null}
    </Work>
  );
}

/**
 * A laser line's sheet with its versions and "Ajustar impresión": the
 * format laid out as the line was paid, and the design for the preview.
 */
function LaserSheet({
  orderId,
  position,
  path,
  config,
  printSpec,
  laser,
  designFileId,
  versions,
  fallback,
}: {
  orderId: string;
  position: number;
  path: string;
  config: unknown;
  printSpec: unknown;
  laser: LaserSettings;
  designFileId: string | null;
  versions: SavedVersion[];
  fallback: ReactNode;
}) {
  const parsed = laserLabelKind.schema.safeParse(config);
  if (!parsed.success)
    return <div className="flex flex-wrap gap-2">{fallback}</div>;
  const { formatId, fit, design } = parsed.data;
  const id = formatId as LaserFormatId;
  const format = laserFormats(laserForLine(laser, id, printSpec).laser).find(
    (f) => f.id === id,
  );
  if (!format) return <div className="flex flex-wrap gap-2">{fallback}</div>;
  // The preview loads the line's own file (the one the PDF places).
  const previewDesign =
    designFileId && design.designFileId === designFileId
      ? {
          id: designFileId,
          fileName: design.fileName,
          format: design.format as DesignFormat,
        }
      : null;
  return (
    <SheetVersions
      orderId={orderId}
      position={position}
      path={path}
      versions={versions}
      format={format}
      fit={fit}
      design={previewDesign}
    />
  );
}

/**
 * A digital line's planilla and cut file with their versions and "Ajustar
 * planilla": laid out with the settings the line was paid with, and the
 * design for the preview.
 */
function DigitalPlanilla({
  orderId,
  position,
  pdfPath,
  pltPath,
  config,
  printSpec,
  digital,
  designFileId,
  versions,
  fallback,
}: {
  orderId: string;
  position: number;
  pdfPath: string;
  pltPath: string;
  config: unknown;
  printSpec: unknown;
  digital: DigitalSettings;
  designFileId: string | null;
  versions: SavedVersion[];
  fallback: ReactNode;
}) {
  const parsed = digitalLabelKind.schema.safeParse(config);
  if (!parsed.success)
    return <div className="flex flex-wrap gap-2">{fallback}</div>;
  const line = parsed.data;
  const { design } = line;
  // The preview loads the line's own file (the one the PDF places).
  const previewDesign =
    designFileId &&
    "designFileId" in design &&
    design.designFileId === designFileId
      ? {
          id: designFileId,
          fileName: design.fileName,
          format: design.format as DesignFormat,
        }
      : null;
  return (
    <PlanillaVersions
      orderId={orderId}
      position={position}
      pdfPath={pdfPath}
      pltPath={pltPath}
      versions={versions.flatMap((v) =>
        v.gapMm === null ? [] : [{ ...v, gapMm: v.gapMm }],
      )}
      config={{
        shape: line.shape,
        widthIn: line.widthIn,
        heightIn: line.heightIn,
        labels: line.labels,
      }}
      digital={digitalForLine(digital, printSpec).digital}
      design={previewDesign}
    />
  );
}

/** The design's id, name and type as the line's config stores them. */
function designRefOf(
  kind: string,
  config: unknown,
): { id: string | null; fileName?: string; format?: string } | undefined {
  if (kind === "laser-label") {
    const parsed = laserLabelKind.schema.safeParse(config);
    if (!parsed.success) return undefined;
    const { design } = parsed.data;
    return {
      id: design.designFileId,
      fileName: design.fileName,
      format: design.format,
    };
  }
  const parsed = digitalLabelKind.schema.safeParse(config);
  if (!parsed.success) return undefined;
  const { design } = parsed.data;
  return {
    id: "designFileId" in design ? design.designFileId : null,
    fileName: "fileName" in design ? design.fileName : undefined,
    format: design.format,
  };
}

/** The block: facts on top, design | print files, then notices. */
function Work({
  testId,
  facts,
  design,
  files,
  children,
}: {
  testId: string;
  facts?: ReactNode;
  design: ReactNode;
  files?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div
      className="mt-4 overflow-hidden rounded-xl border text-sm"
      data-testid={testId}
    >
      {facts ? (
        <div className="bg-muted/40 grid gap-px border-b sm:grid-cols-3">
          {facts}
        </div>
      ) : null}
      <div className={cn("grid", files && "sm:grid-cols-2 sm:divide-x")}>
        <Panel title="Diseño del cliente" icon={<FileImageIcon />}>
          {design}
        </Panel>
        {files ? (
          <Panel
            title="Archivos de impresión"
            icon={<PrinterIcon />}
            className="max-sm:border-t"
          >
            {files}
          </Panel>
        ) : null}
      </div>
      {children ? (
        <div className="space-y-1.5 border-t px-4 py-3">{children}</div>
      ) : null}
    </div>
  );
}

function Panel({
  title,
  icon,
  className,
  children,
}: {
  title: string;
  icon: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className={cn("space-y-2.5 px-4 py-3", className)}
    >
      <h3 className="text-muted-foreground flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase [&_svg]:size-3.5">
        {icon}
        {title}
      </h3>
      {children}
    </section>
  );
}

function Fact({
  label,
  value,
  detail,
  icon,
}: {
  label: string;
  value: string;
  detail?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="bg-card min-w-0 px-4 py-3">
      <p className="text-muted-foreground text-xs font-medium">{label}</p>
      <p className="mt-0.5 flex items-center gap-2 text-lg leading-tight font-semibold">
        {icon}
        {value}
      </p>
      {detail ? (
        <p className="text-muted-foreground mt-0.5 text-xs">{detail}</p>
      ) : null}
    </div>
  );
}

/** "20 hojas", with "(2 × 10)" when the line was paid more than once. */
function SheetsFact({
  facts,
  word,
  detail,
}: {
  facts: { sheets: number; quantity: number };
  word: string;
  detail?: string;
}) {
  const [value, extra] = sheetsText(facts, word, `${word}s`).split(" (");
  return (
    <Fact
      label="Imprime"
      value={value}
      detail={[extra && `(${extra}`, detail].filter(Boolean).join(" · ")}
    />
  );
}

/** B/N or color, with a swatch so it reads at a glance. */
function ColorFact({ print }: { print: LaserPrint }) {
  return (
    <Fact
      label="Impresión"
      value={LASER_PRINT_TEXT[print]}
      icon={
        print === "bw" ? (
          <span
            aria-hidden
            className="border-foreground size-4 shrink-0 rounded-full border bg-[linear-gradient(90deg,var(--foreground)_50%,var(--background)_50%)]"
          />
        ) : (
          <span
            aria-hidden
            className="size-4 shrink-0 rounded-full bg-[conic-gradient(#ef4444,#facc15,#22c55e,#3b82f6,#ef4444)]"
          />
        )
      }
    />
  );
}

/**
 * The customer's file as uploaded: its name, then the download. The name
 * comes from the line's config and the download from the order line, so the
 * name shows only when both are the same file.
 */
function designOf(
  designFileId: string | null,
  ref?: { id: string | null; fileName?: string; format?: string },
): ReactNode {
  const named =
    ref?.fileName && (designFileId === null || ref.id === designFileId)
      ? ref
      : null;
  return (
    <>
      {named ? (
        <p className="flex min-w-0 items-center gap-2">
          <span className="truncate font-medium" title={named.fileName}>
            {named.fileName}
          </span>
          {named.format ? (
            <span className="bg-muted shrink-0 rounded px-1.5 py-0.5 text-[0.7rem] font-semibold">
              {named.format.toUpperCase()}
            </span>
          ) : null}
        </p>
      ) : null}
      {designFileId ? (
        <FileButton href={`/api/design-files/${designFileId}`}>
          <DownloadIcon aria-hidden />
          Descargar diseño
        </FileButton>
      ) : (
        <p className="text-muted-foreground">
          {named
            ? "Archivo anterior, sin descarga aquí."
            : "Sin archivo descargable."}
        </p>
      )}
    </>
  );
}

function FileButton({
  href,
  primary,
  children,
}: {
  href: string;
  primary?: boolean;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      className={cn(
        buttonVariants({ variant: primary ? "default" : "outline" }),
        "shadow-xs",
        // Secondary files still read as buttons on the white card.
        !primary &&
          "border-brand/50 text-brand-ink hover:bg-brand/10 hover:text-brand-ink",
      )}
    >
      {children}
    </a>
  );
}

function Notice({
  tone,
  children,
}: {
  tone?: "warn" | "error";
  children: ReactNode;
}) {
  return (
    <p
      className={cn(
        "text-xs",
        tone === "error"
          ? "text-destructive text-sm"
          : tone === "warn"
            ? "text-sm text-amber-700 dark:text-amber-400"
            : "text-muted-foreground",
      )}
    >
      {children}
    </p>
  );
}
