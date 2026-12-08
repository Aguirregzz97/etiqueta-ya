import { staffLabel } from "@/lib/label-kinds";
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
import { LAMINATES, MATERIALS } from "@/lib/configurator/options";
import type { LaserPrint } from "@/lib/laser/pricing";
import { findLaserFormat, type LaserFormatId } from "@/lib/laser/formats";
import { marksClear, printLayout } from "@/lib/print/line-layout";
import { placeable } from "@/lib/print/placeable";
import { digitalForLine, laserForLine } from "@/lib/print/print-spec";
import type { DigitalSettings, LaserSettings } from "@/lib/settings/schema";
import { cn } from "@/lib/utils";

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
  digital: current,
  laser,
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
}) {
  if (!hasPrintWork(kind)) return null;
  const testId = `print-files-${position}`;
  const base = `/api/admin/pedidos/${orderId}/lineas/${position}`;

  if (kind === "laser-label") {
    const parsed = laserLabelKind.schema.safeParse(config);
    if (!parsed.success) {
      return <Work testId={testId} design={designOf(designFileId)} />;
    }
    const { formatId, print, labels, design } = parsed.data;
    const format = findLaserFormat(formatId);
    const designBox = designOf(designFileId, {
      id: design.designFileId,
      fileName: design.fileName,
      format: design.format,
    });
    if (!format) {
      return (
        <Work testId={testId} design={designBox}>
          <Notice tone="error">
            Este formato ya no existe; prepara la hoja a mano.
          </Notice>
        </Work>
      );
    }
    const { laser: settings, frozen } = laserForLine(
      laser,
      formatId as LaserFormatId,
      printSpec,
    );
    const sheets = Math.max(
      settings.minSheets,
      Math.ceil(labels / format.perSheet),
    );
    return (
      <Work
        testId={testId}
        facts={
          <>
            <SheetsFact sheets={sheets} quantity={quantity} word="hoja" />
            <ColorFact print={print} />
            <Fact label="Formato" value={`${format.perSheet} por hoja`} />
          </>
        }
        design={designBox}
        files={
          <>
            <FileButton href={`${base}/hoja.pdf`} primary>
              <DownloadIcon aria-hidden />
              Hoja (PDF)
            </FileButton>
            <p className="text-muted-foreground text-xs">
              Imprime al 100 % (tamaño real), sin ajustar a la página.
            </p>
          </>
        }
      >
        {!placeable(design.format) ? (
          <Notice tone="warn">
            Este diseño ({design.format.toUpperCase()}) no se coloca solo: la
            hoja trae el lugar de cada etiqueta para colocarlo a mano.
          </Notice>
        ) : null}
        {!frozen ? (
          <Notice>
            Pedido anterior a guardar la hoja: usa los ajustes actuales.
          </Notice>
        ) : null}
      </Work>
    );
  }

  const parsed = digitalLabelKind.schema.safeParse(config);
  if (!parsed.success) {
    return <Work testId={testId} design={designOf(designFileId)} />;
  }
  const line = parsed.data;
  const { digital, frozen } = digitalForLine(current, printSpec);
  const layout = printLayout(line, digital);
  const bleedIn = digital.bleedMm / 25.4;
  const format = line.design.format;
  const designBox = designOf(designFileId, {
    id: "designFileId" in line.design ? line.design.designFileId : null,
    fileName: "fileName" in line.design ? line.design.fileName : undefined,
    format,
  });
  if (layout.perSheet === 0) {
    return (
      <Work testId={testId} design={designBox}>
        <Notice tone="error">
          Esta medida ya no cabe en la planilla con los ajustes actuales.
        </Notice>
      </Work>
    );
  }
  const material = MATERIALS.find((m) => m.id === line.material)?.label;
  const laminate = LAMINATES.find((l) => l.id === line.laminate)?.label;
  return (
    <Work
      testId={testId}
      facts={
        <>
          <SheetsFact
            sheets={layout.sheets}
            quantity={quantity}
            word="planilla"
            detail={`${layout.perSheet} por planilla`}
          />
          <ColorFact print="color" />
          {material ? (
            <Fact label="Material" value={material} detail={laminate} />
          ) : null}
        </>
      }
      design={designBox}
      files={
        <div className="flex flex-wrap gap-2">
          <FileButton href={`${base}/planilla.pdf`} primary>
            <DownloadIcon aria-hidden />
            Planilla (PDF)
          </FileButton>
          <FileButton href={`${base}/corte.plt`}>
            <ScissorsIcon aria-hidden />
            Corte (PLT)
          </FileButton>
        </div>
      }
    >
      {!placeable(format) ? (
        <Notice tone="warn">
          Este diseño ({format.toUpperCase()}) no se coloca solo: la planilla
          trae las marcas y el lugar de cada etiqueta para colocarlo a mano.
        </Notice>
      ) : null}
      {!frozen ? (
        <Notice>
          Pedido anterior a guardar la planilla: usa los ajustes actuales.
        </Notice>
      ) : null}
      {!marksClear(layout, bleedIn) ? (
        <Notice tone="error">
          Los márgenes de la planilla tocan las marcas de registro: revisa
          Ajustes → {staffLabel("digital")}.
        </Notice>
      ) : null}
    </Work>
  );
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

/** "20 hojas", with "2 × 10" when the line was paid more than once. */
function SheetsFact({
  sheets,
  quantity,
  word,
  detail,
}: {
  sheets: number;
  quantity: number;
  word: string;
  detail?: string;
}) {
  const total = sheets * quantity;
  const extra = quantity > 1 ? `${quantity} × ${sheets}` : null;
  return (
    <Fact
      label="Imprime"
      value={`${total} ${total === 1 ? word : `${word}s`}`}
      detail={[extra && `(${extra})`, detail].filter(Boolean).join(" · ")}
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
