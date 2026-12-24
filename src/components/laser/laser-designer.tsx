"use client";

import { WaiverNote } from "@/components/pricing/waiver-note";
import { Loader2Icon, RulerIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  AddFeedback,
  type AddFeedbackState,
} from "@/components/cart/add-feedback";
import { CART_MESSAGES, useCart } from "@/components/cart/cart-provider";
import { FileDrop } from "@/components/configurator/file-drop";
import { StepCard, type StepStatus } from "@/components/configurator/step-card";
import { Zoomable, designKey } from "@/components/configurator/zoomable";
import {
  PrintSampleButton,
  PrintSampleDialog,
  useIsStaff,
} from "@/components/print-sample/print-sample-dialog";
import { LabelKindIntro } from "@/components/site/label-kind-intro";
import type { EditSource } from "@/components/configurator/use-edit-line";
import { Button } from "@/components/ui/button";
import type { DesignFileRef } from "@/lib/cart/kinds/digital-label";
import { LASER_PRINT_TEXT } from "@/lib/cart/kinds/laser-label";
import { MAX_LINES } from "@/lib/cart/types";
import { formatPrice } from "@/lib/catalog/products";
import {
  checkFile,
  isLowResolution,
  type FileError,
} from "@/lib/design-file/check-file";
import {
  DesignReviewDialog,
  type ReviewFact,
} from "@/components/design-review/design-review-dialog";
import { DESIGN_REVIEW } from "@/lib/label-kinds";
import {
  drawReady,
  readyDesign,
  readyFileName,
  readyFormatFor,
  type ReadyDesign,
} from "@/lib/laser/ready-designs";
import { ReadyDesignPicker } from "./ready-design-picker";
import { revokeDesignAsset } from "@/lib/design-file/downscale";
import { loadDesign } from "@/lib/design-file/load-design";
import type { DesignAsset } from "@/lib/design-file/types";
import {
  uploadDesignFile,
  uploadErrorMessage,
} from "@/lib/design-files/upload";
import {
  bestFormatId,
  designRatioOf,
  effectiveFit,
  fitDirection,
  fitsFormat,
  type FitMode,
} from "@/lib/laser/fit";
import {
  FIT_AUTO_TEXT,
  FIT_MODES_TEXT,
  fitOptionNote,
} from "@/lib/laser/fit-text";
import {
  formatSize,
  laserFormats,
  type LaserFormat,
  type LaserFormatId,
} from "@/lib/laser/formats";
import {
  laserSheetPresets,
  quoteLaserLabels,
  type LaserPrint,
  type LaserQuote,
} from "@/lib/laser/pricing";
import { laserSampleNotices } from "@/lib/print/sample-facts";
import type { LaserSettings } from "@/lib/settings/schema";
import { cn } from "@/lib/utils";
import type { ExchangeRate } from "@/lib/fx/banxico";
import { FormatPicker } from "./format-picker";
import { LaserCostBreakdown } from "./laser-cost-breakdown";
import { LaserQuantity } from "./laser-quantity";
import { PriceLines } from "@/components/pricing/price-lines";
import { partsFromQuote } from "@/lib/pricing/parts";
import { FittedLabel, FittedSheet, MeasuredLabel } from "./label-preview";
import { SizeGuideDialog } from "./size-guide-dialog";
import { useLaserSource, type LaserSource } from "./use-laser-source";

const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
});
/** Per-label prices: small labels cost about $0.10, so show a third decimal. */
const unitMxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  minimumFractionDigits: 2,
  maximumFractionDigits: 3,
});
const count = (n: number) => n.toLocaleString("es-MX");
const sizeText = (f: LaserFormat) =>
  formatSize(f.labelWidthIn, f.labelHeightIn);

const revoke = revokeDesignAsset;

/** "Revisa tu diseño": what the customer chose. */
function reviewFacts(
  format: LaserFormat,
  print: LaserPrint,
  fit: FitMode,
  fitAuto: boolean,
  quote: LaserQuote,
): ReviewFact[] {
  return [
    {
      label: "Formato",
      value: `${sizeText(format)} · ${format.perSheet} por hoja`,
    },
    { label: "Impresión", value: LASER_PRINT_TEXT[print] },
    {
      label: "Ajuste",
      value: fitAuto ? FIT_AUTO_TEXT : FIT_MODES_TEXT[fit],
    },
    {
      label: "Cantidad",
      // What they get (whole sheets, at least the minimum), not what they typed.
      value: DESIGN_REVIEW.quantity(
        quote.labelsDelivered,
        quote.sheets,
        "hoja",
      ),
    },
    { label: "Total con IVA", value: mxn.format(quote.total) },
  ];
}

/** "Revisa tu diseño": the problems the designer already pointed out. */
function reviewWarnings(
  asset: DesignAsset,
  format: LaserFormat,
  fit: FitMode,
  fitAuto: boolean,
  ratio: number | null,
  print: LaserPrint,
): string[] {
  const text = DESIGN_REVIEW.warnings;
  // The preview is already in grays; this says why.
  const bw = print === "bw" ? [text.blackAndWhite] : [];
  if (asset.kind === "placeholder") return [text.noPreview, ...bw];
  const warnings: string[] = [...bw];
  if (isLowResolution(asset, format.labelWidthIn, format.labelHeightIn, fit)) {
    warnings.push(text.lowResolution);
  }
  // A different shape the customer chose to fill the label with: its edges
  // are cut off. Not for one fitted without asking ("Ajustada a la
  // etiqueta"), which they never chose.
  if (
    fit === "cover" &&
    !fitAuto &&
    ratio !== null &&
    !fitsFormat(ratio, format)
  ) {
    warnings.push(text.cropped);
  }
  if ((asset.pageCount ?? 1) > 1) warnings.push(text.pdfPages);
  return warnings;
}

function formatById(
  formats: readonly LaserFormat[],
  id: LaserFormatId,
): LaserFormat {
  const found = formats.find((f) => f.id === id);
  if (!found) throw new Error(`Unknown laser format: ${id}`);
  return found;
}

type Step = 1 | 2 | 3 | 4;
const STEPS: readonly Step[] = [1, 2, 3, 4];

interface LaserDesignerProps {
  mxnPerUsd: number;
  /** Saved margins and sheet layouts. */
  laser: LaserSettings;
  /** Set only when the internal cost breakdown shows (ENV=local). */
  costsFx?: ExchangeRate | null;
  /** From ?formato=; counts as the customer's choice. */
  initialFormatId?: LaserFormatId;
  /** From ?impresion=color|bn (a use page's link). */
  initialPrint?: LaserPrint;
  /** Cart line to edit (?editar=), or a past order's line (?pedido=&linea=). */
  source?: EditSource;
}

export function LaserDesigner({
  mxnPerUsd,
  laser,
  costsFx = null,
  initialFormatId,
  initialPrint,
  source: sourceProp,
}: LaserDesignerProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { add, replace, items, status } = useCart();

  // Stable across renders, so the loader runs once per source.
  const sourceKey = sourceProp
    ? sourceProp.from === "cart"
      ? `cart:${sourceProp.lineId}`
      : `order:${sourceProp.orderId}:${sourceProp.position}`
    : "";
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by value
  const source = useMemo(() => sourceProp, [sourceKey]);

  const [file, setFile] = useState<File | null>(null);
  const [asset, setAsset] = useState<DesignAsset | null>(null);
  const [fileError, setFileError] = useState<FileError | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [formatId, setFormatId] = useState<LaserFormatId>(
    initialFormatId ?? "50",
  );
  // A format choice belongs to one design. "next": picked with no design on
  // screen or while a file loads (or given by the URL), so the next design
  // that loads keeps it; null: the next design gets its best format. A
  // design whose shape we can't measure leaves it for the one after.
  const formatPickedFor = useRef<"next" | null>(
    initialFormatId ? "next" : null,
  );
  // What the customer picked in the fit question. It's kept across formats:
  // the current one applies it only when its shape differs, and each card
  // in the picker applies it to its own format (`effectiveFit`).
  const [fitChoice, setFit] = useState<FitMode>("contain");
  // A reopened line (editing, "Pedir de nuevo") keeps the fit it was saved
  // with, while it's the same design and format and the customer hasn't
  // picked: lines saved before automatic filling print as they did.
  const [savedFit, setSavedFit] = useState<{
    fit: FitMode;
    auto: boolean;
    formatId: string;
    asset: DesignAsset;
  } | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [print, setPrint] = useState<LaserPrint>(initialPrint ?? "bw");
  // Every preview shows the design as it prints: in grays for "Blanco y negro".
  const gray = print === "bw";
  // null: the customer hasn't chosen a count, so it follows the minimum,
  // laser.minSheets × the format's labels per sheet (switching formats keeps
  // the same number of sheets, not the same number of labels).
  const [labels, setLabels] = useState<number | null>(null);
  // A whole-sheet option the customer picked: it stays that many sheets when
  // the format changes (labels follow). Wins over `labels`.
  const [sheetPick, setSheetPick] = useState<number | null>(null);
  const [customQuantity, setCustomQuantity] = useState(false);
  // The sheet is what they buy; "Una etiqueta" zooms into one label, for
  // small formats where the sheet's labels are tiny.
  const [view, setView] = useState<"sheet" | "label">("sheet");
  const [measures, setMeasures] = useState(true);
  const [uploadLabel, setUploadLabel] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<AddFeedbackState>({ kind: "idle" });
  const [touched, setTouched] = useState<ReadonlySet<Step>>(() => new Set());
  const [loaded, setLoaded] = useState<LaserSource | null>(null);
  const [sampleOpen, setSampleOpen] = useState(false);
  // A ready-made design on screen ("Usa uno listo"): it's redrawn for each
  // format it suits, so it always has the label's shape.
  const [readyId, setReadyId] = useState<string | null>(null);
  // One building now (cards off), or the last one failed.
  const [preparingReady, setPreparingReady] = useState(false);
  const [readyError, setReadyError] = useState<string | null>(null);
  // Counts picks, so only the latest one loads (pickReady).
  const readyPick = useRef(0);
  const isStaff = useIsStaff();

  // Release replaced previews, and the last one on unmount.
  const assetRef = useRef<DesignAsset | null>(null);
  useEffect(() => {
    const previous = assetRef.current;
    assetRef.current = asset;
    if (previous && previous !== asset) revoke(previous);
  }, [asset]);
  const latestUpload = useRef(0);
  useEffect(
    () => () => {
      latestUpload.current++;
      revoke(assetRef.current);
    },
    [],
  );

  const restore = useCallback((s: LaserSource) => {
    latestUpload.current++; // cancel any in-flight load
    setReadyId(null); // the line's own file, even if it began as a ready one
    // The reopened line's format is its design's; a new design re-picks.
    formatPickedFor.current = null;
    setFile(s.file);
    setAsset(s.asset);
    setFileError(null);
    setLoadingFile(false);
    setFormatId(s.config.formatId as LaserFormatId);
    setPrint(s.config.print);
    setFit(s.config.fit);
    setSavedFit({
      fit: s.config.fit,
      auto: s.config.fitAuto === true,
      formatId: s.config.formatId,
      asset: s.asset,
    });
    setLabels(s.config.labels);
    setSheetPick(null);
    setCustomQuantity(false);
    setLoaded(s);
  }, []);
  const edit = useLaserSource(source, restore);
  const reordering = source?.from === "order";
  const loadingEdit = edit.status === "loading";
  const editing = edit.status === "ready" && edit.lineId !== null;

  const busyLabel = uploadLabel ?? (loadingEdit ? "Cargando tu diseño…" : null);
  const busy = busyLabel !== null;
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

  const formats = useMemo(() => laserFormats(laser), [laser]);
  const format = formatById(formats, formatId);
  const ratio = asset ? designRatioOf(asset) : null;
  // The fit question only shows when the shape differs; a design with the
  // label's shape fills it (`effectiveFit`), so a hidden earlier choice
  // never reaches the cart. A reopened line keeps its own (`savedFit`).
  const kept =
    savedFit && savedFit.asset === asset && savedFit.formatId === formatId
      ? savedFit
      : null;
  const fit: FitMode = kept ? kept.fit : effectiveFit(ratio, format, fitChoice);
  // Filled without asking: the cart says "Ajustada a la etiqueta".
  const fitAuto = kept
    ? kept.auto
    : ratio !== null && fitsFormat(ratio, format);
  const minimumLabels = laser.minSheets * format.perSheet;
  const requested =
    sheetPick !== null
      ? sheetPick * format.perSheet
      : (labels ?? minimumLabels);
  const quote = quoteLaserLabels(
    { formatId, print, labels: requested },
    mxnPerUsd,
    laser,
  );
  const presetQuotes = laserSheetPresets(laser.minSheets).map((sheets) =>
    quoteLaserLabels(
      { formatId, print, labels: sheets * format.perSheet },
      mxnPerUsd,
      laser,
    ),
  );

  const touch = (step: Step) =>
    setTouched((prev) => (prev.has(step) ? prev : new Set(prev).add(step)));
  const lastTouched = Math.max(0, ...touched);
  const isDone = (step: Step) =>
    step === 1 ? asset !== null : touched.has(step) || lastTouched > step;
  const active = STEPS.find((step) => !isDone(step));
  const stepStatus = (step: Step): StepStatus =>
    isDone(step) ? "done" : step === active ? "active" : "idle";

  /**
   * Loads a design. `readyDesignId`: the ready-made design it was built
   * from (null for the customer's own file); it only counts once loaded, so
   * a refused or replaced file never changes which one is picked.
   */
  const onFile = async (next: File, readyDesignId: string | null = null) => {
    if (busy) return;
    const check = checkFile(next.name, next.size);
    if (!check.ok) {
      setFileError(check.error);
      return;
    }
    const id = ++latestUpload.current;
    setFileError(null);
    setLoadingFile(true);
    // A new upload: PDFs are read as their TrimBox (pdf-box.ts).
    const nextAsset = await loadDesign(next, check.format, "trim");
    if (id !== latestUpload.current) {
      revoke(nextAsset);
      return;
    }
    setLoadingFile(false);
    setAsset(nextAsset);
    setFile(next);
    setReadyId(readyDesignId);
    setFeedback({ kind: "idle" });
    const nextRatio = designRatioOf(nextAsset);
    if (nextRatio !== null) {
      if (formatPickedFor.current !== "next") {
        const best = bestFormatId(nextRatio);
        setFormatId(best);
        writeFormatParam(best);
      }
      formatPickedFor.current = null;
    }
  };

  /** Keeps ?formato= in step with the format on screen. */
  const writeFormatParam = (id: LaserFormatId) => {
    // Keep any other query params (e.g. ?editar=, utm_*).
    const params = new URLSearchParams(window.location.search);
    params.set("formato", id);
    // History API only: router.replace would re-render this dynamic page on
    // the server (and could re-read the exchange rate) on every click.
    window.history.replaceState(null, "", `${pathname}?${params.toString()}`);
  };

  const pickReady = async (
    design: ReadyDesign,
    target: LaserFormatId = readyFormatFor(design, formatId),
  ) => {
    if (busy) return;
    // Only the latest pick counts: a newer pick, a format change or an
    // upload while this one builds makes it step aside.
    const seq = ++readyPick.current;
    const uploadAt = latestUpload.current;
    setPreparingReady(true);
    setReadyError(null);
    let next: File;
    try {
      const { readyDesignPdf } = await import("@/lib/laser/ready-design-pdf");
      const bytes = await readyDesignPdf(
        drawReady(design, target),
        design.name,
      );
      next = new File([bytes as BlobPart], readyFileName(design), {
        type: "application/pdf",
      });
    } catch (error) {
      console.error("Ready-made design failed", error);
      if (seq === readyPick.current) {
        setPreparingReady(false);
        setReadyError("No pudimos cargar este diseño. Intenta de nuevo.");
      }
      return;
    }
    if (seq !== readyPick.current || uploadAt !== latestUpload.current) return;
    setPreparingReady(false);
    if (target !== formatId) {
      setFormatId(target);
      writeFormatParam(target);
    }
    // The design was drawn for this format: loading it mustn't re-pick.
    formatPickedFor.current = "next";
    await onFile(next, design.id);
  };

  const selectFormat = (id: LaserFormatId) => {
    // A ready-made design still building for the old format steps aside.
    readyPick.current++;
    setPreparingReady(false);
    setFormatId(id);
    // With a design on screen (and none loading) the pick is that design's;
    // otherwise it waits for the next design to load.
    formatPickedFor.current = asset && !loadingFile ? null : "next";
    setFeedback({ kind: "idle" });
    writeFormatParam(id);
    // A ready-made design that suits the new format is redrawn for it.
    const ready = readyId ? readyDesign(readyId) : undefined;
    if (ready && ready.formats.includes(id)) void pickReady(ready, id);
  };

  // Another use page's link while the designer is open (?formato=&impresion=):
  // its format and print apply over the design in progress. A link without
  // them (the header's) changes nothing, so navigating never loses the work.
  const linkKey = `${initialFormatId ?? ""}:${initialPrint ?? ""}`;
  const appliedLink = useRef(linkKey);
  useEffect(() => {
    if (linkKey === appliedLink.current) return;
    appliedLink.current = linkKey;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- follows a link, once
    if (initialPrint) setPrint(initialPrint);
    if (initialFormatId) selectFormat(initialFormatId);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by the link
  }, [linkKey]);

  const addToCart = async () => {
    if (!asset || !file) {
      setFeedback({
        kind: "error",
        message: "Sube tu diseño para agregarlo al carrito.",
      });
      return;
    }
    // Check the add can succeed before uploading, so no blob is orphaned.
    if (status !== "ready" || (!editing && items.length >= MAX_LINES)) {
      setFeedback({
        kind: "error",
        message:
          status !== "ready" ? CART_MESSAGES.loading : CART_MESSAGES.full,
      });
      return;
    }
    setFeedback({ kind: "idle" });
    setUploadLabel("Subiendo diseño…");
    try {
      const designFileId =
        loaded && file === loaded.file
          ? loaded.config.design.designFileId
          : await uploadDesignFile(file, asset, (pct) =>
              setUploadLabel(`Subiendo diseño… ${Math.round(pct)}%`),
            );
      const design: DesignFileRef = {
        designFileId,
        fileName: asset.fileName,
        format: asset.format,
      };
      const input = {
        kind: "laser-label" as const,
        config: {
          formatId,
          print,
          fit,
          ...(fitAuto ? { fitAuto: true as const } : {}),
          labels: requested,
          design,
        },
        quantity: 1,
      };
      const editedLine = loaded?.lineId ?? null;
      const result = editedLine
        ? await replace(editedLine, input)
        : await add(input);
      if (result.ok && editedLine) {
        router.push("/carrito");
        return;
      }
      setFeedback(
        result.ok
          ? { kind: "added" }
          : { kind: "error", message: result.message },
      );
    } catch (error) {
      setFeedback({ kind: "error", message: uploadErrorMessage(error) });
    } finally {
      setUploadLabel(null);
    }
  };

  // "Revisa tu diseño" comes before the upload and the add.
  const [reviewOpen, setReviewOpen] = useState(false);
  // Without a design the dialog unmounts: never let it reopen by itself.
  if (!(asset && file) && reviewOpen) setReviewOpen(false);
  const priceProps = {
    quote,
    hasDesign: Boolean(file),
    onAdd: () => {
      const cartReady =
        status === "ready" && (editing || items.length < MAX_LINES);
      if (asset && file && cartReady) setReviewOpen(true);
      // No design, or a full or loading cart: say so before any review.
      else void addToCart();
    },
    busyLabel,
    actionLabel: editing ? "Actualizar carrito" : "Agregar al carrito",
    // A replacement file still loading: adding now would add the old one.
    disabled: !file || loadingFile || status === "loading",
    hint: null,
    footer: <AddFeedback state={feedback} />,
    extra: isStaff ? (
      <PrintSampleButton
        onClick={() => setSampleOpen(true)}
        disabled={!file || !asset || loadingFile || busy}
      />
    ) : null,
  };
  const sample =
    isStaff && file && asset
      ? {
          notices: laserSampleNotices({
            format: asset.format,
            readable: asset.kind === "image",
          }),
        }
      : null;
  // Without a design the dialog unmounts: never let it reopen by itself.
  if (!sample && sampleOpen) setSampleOpen(false);

  return (
    <div className="mx-auto grid w-full max-w-7xl flex-1 gap-6 p-4 lg:grid-cols-[1.4fr_1fr] lg:gap-8 lg:p-8">
      <LabelKindIntro
        className="lg:col-start-2"
        kind="laser"
        compact={sourceProp !== undefined}
      />

      <div className="relative flex flex-col lg:sticky lg:top-[calc(var(--header-h)+2rem)] lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:h-[calc(100svh-var(--header-h)-4rem)] lg:overflow-hidden lg:rounded-2xl lg:border">
        <div className="contents" inert={loadingEdit}>
          <div className="bg-muted/30 relative h-[45vh] min-h-72 overflow-hidden rounded-2xl border bg-[radial-gradient(var(--border)_1px,transparent_1px)] [background-size:18px_18px] lg:h-auto lg:min-h-0 lg:flex-1 lg:rounded-none lg:border-0">
            {view === "sheet" ? (
              // Like the digital planilla: zoom and pan the whole sheet.
              <Zoomable
                resetKey={`${designKey(asset)}|${format.id}|${fit}|${measures}`}
              >
                {(zoom) => (
                  <div className="absolute inset-x-6 top-16 bottom-14 lg:inset-x-12 lg:top-20 lg:bottom-16">
                    <FittedSheet
                      asset={asset}
                      format={format}
                      fit={fit}
                      measures={measures}
                      zoom={zoom}
                      grayscale={gray}
                      className="size-full"
                    />
                  </div>
                )}
              </Zoomable>
            ) : (
              <div className="absolute inset-x-6 top-16 bottom-14 lg:inset-x-12 lg:top-20 lg:bottom-16">
                {measures ? (
                  <MeasuredLabel
                    asset={asset}
                    format={format}
                    fit={fit}
                    grayscale={gray}
                    className="size-full"
                  />
                ) : (
                  <FittedLabel
                    asset={asset}
                    format={format}
                    fit={fit}
                    grayscale={gray}
                    className="size-full"
                    labelClassName="shadow-md"
                  />
                )}
              </div>
            )}
            <div
              role="group"
              aria-label="Vista previa"
              className="bg-background/80 absolute top-3 left-3 flex gap-0.5 rounded-full border p-0.5 shadow-sm backdrop-blur"
            >
              {(
                [
                  ["sheet", "Hoja"],
                  ["label", "Una etiqueta"],
                ] as const
              ).map(([m, text]) => (
                <Button
                  key={m}
                  type="button"
                  size="sm"
                  variant={view === m ? "default" : "ghost"}
                  className="rounded-full px-3"
                  aria-pressed={view === m}
                  onClick={() => setView(m)}
                >
                  {text}
                </Button>
              ))}
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="bg-background/80 absolute top-3 right-3 rounded-full shadow-sm backdrop-blur"
              aria-pressed={measures}
              onClick={() => setMeasures((m) => !m)}
            >
              <RulerIcon data-icon="inline-start" />
              {/* Phones: just the ruler, so it never crowds the view switch. */}
              <span className="sr-only sm:not-sr-only">Medidas</span>
            </Button>
            <p
              className="bg-background/80 absolute bottom-3 left-3 rounded-full border px-3 py-1.5 text-xs tabular-nums shadow-sm backdrop-blur"
              data-testid="preview-caption"
            >
              {view === "sheet"
                ? `Hoja carta · ${format.perSheet} ${format.perSheet === 1 ? "etiqueta" : "etiquetas"}`
                : `Una etiqueta · ${sizeText(format)}${format.perSheet > 1 ? " · ampliada" : ""}`}
            </p>
          </div>
          <LaserPrice
            variant="bar"
            className="hidden border-t lg:flex"
            {...priceProps}
          />
        </div>
        {loadingEdit ? <EditLoadingOverlay /> : null}
      </div>

      <div className="flex min-w-0 flex-col gap-4 lg:col-start-2">
        <p role="status" className="sr-only">
          {hydrated && loadingEdit ? "Cargando tu diseño…" : ""}
        </p>
        {reordering && (loadingEdit || edit.status === "ready") ? (
          <div className="bg-brand/10 flex items-start justify-between gap-3 rounded-xl px-4 py-3 text-sm">
            <div className="space-y-0.5">
              <p className="font-medium">
                {edit.status === "ready" && edit.orderLabel
                  ? `Pidiendo de nuevo de tu pedido ${edit.orderLabel}`
                  : "Pidiendo de nuevo de tu pedido"}
              </p>
              <p className="text-muted-foreground">
                Cambia el tamaño, la impresión o la cantidad y agrégalo al
                carrito.
              </p>
            </div>
            {source?.from === "order" ? (
              <Link
                href={`/pedido/${source.orderId}`}
                className="shrink-0 font-medium underline underline-offset-4"
              >
                Ver pedido
              </Link>
            ) : null}
          </div>
        ) : !reordering && (loadingEdit || editing) ? (
          <div className="bg-muted/50 flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm">
            <span>Editando un producto de tu carrito</span>
            <Link
              href="/carrito"
              className="font-medium underline underline-offset-4"
            >
              Cancelar
            </Link>
          </div>
        ) : null}
        {loadingEdit ? <EditLoadingSkeleton /> : null}
        {edit.status === "missing" ? (
          <div role="status" className="rounded-lg border px-3 py-2 text-sm">
            {reordering
              ? "No pudimos cargar el diseño de este pedido."
              : "No encontramos este diseño en tu carrito."}{" "}
            <Link
              href="/etiquetas-en-hoja"
              className="font-medium underline underline-offset-4"
            >
              Empezar un diseño nuevo
            </Link>
          </div>
        ) : null}

        {/* Options can't change while the design uploads: the cart line
            would no longer match what the customer sees. */}
        <fieldset
          disabled={busy}
          hidden={loadingEdit}
          className={cn(
            "min-w-0 space-y-4 transition-opacity",
            busy && "opacity-60",
          )}
        >
          <StepCard step={1} title="Tu diseño" status={stepStatus(1)}>
            <FileDrop
              asset={asset}
              fileError={fileError}
              loading={loadingFile}
              widthIn={format.labelWidthIn}
              heightIn={format.labelHeightIn}
              fit={fit}
              // Their own design: the ready-made pick ends once it loads.
              onFile={(f) => void onFile(f)}
            />
            <ReadyDesignPicker
              formatId={formatId}
              selectedId={readyId}
              grayscale={gray}
              disabled={busy || loadingFile || preparingReady}
              error={readyError}
              onPick={(design) => void pickReady(design)}
            />
          </StepCard>

          <StepCard
            step={2}
            title="¿Cuántas por hoja?"
            status={stepStatus(2)}
            summary={`${sizeText(format)} · ${format.perSheet} por hoja`}
          >
            <FormatPicker
              formats={formats}
              asset={asset}
              ratio={ratio}
              fit={fitChoice}
              grayscale={gray}
              value={formatId}
              onChange={(id) => {
                touch(2);
                selectFormat(id);
              }}
            />
            <FitChoice
              asset={asset}
              ratio={ratio}
              format={format}
              fit={fit}
              grayscale={gray}
              onFit={(next) => {
                touch(2);
                setFit(next);
                // The customer chose: the reopened line's fit no longer applies.
                setSavedFit(null);
              }}
              onHelp={() => setGuideOpen(true)}
            />
            <p className="text-muted-foreground text-sm">
              ¿Necesitas una plantilla?{" "}
              <a
                href={`/api/laser/plantilla/${format.id}`}
                download
                className="text-brand-ink font-medium underline-offset-4 hover:underline"
                data-testid="template-link"
              >
                Descarga la de {sizeText(format)}
              </a>{" "}
              para diseñar a la medida, o mira la{" "}
              <button
                type="button"
                onClick={() => setGuideOpen(true)}
                className="text-brand-ink font-medium underline-offset-4 hover:underline"
                data-testid="size-guide-link"
              >
                Guía de tamaños
              </button>
              .
            </p>
            <SizeGuideDialog
              open={guideOpen}
              onOpenChange={setGuideOpen}
              formats={formats}
              format={format}
              ratio={ratio}
            />
          </StepCard>

          <StepCard
            step={3}
            title="Impresión"
            status={stepStatus(3)}
            summary={LASER_PRINT_TEXT[print]}
          >
            <PrintChoice
              value={print}
              showPrices={Boolean(file)}
              quoteFor={(p) =>
                quoteLaserLabels(
                  { formatId, print: p, labels: requested },
                  mxnPerUsd,
                  laser,
                )
              }
              onChange={(p) => {
                touch(3);
                setPrint(p);
                setFeedback({ kind: "idle" });
              }}
            />
          </StepCard>

          <StepCard
            step={4}
            title="Cantidad"
            status={stepStatus(4)}
            summary={`${count(quote.labelsDelivered)} etiquetas`}
          >
            <LaserQuantity
              key={`${formatId}:${requested}`}
              requested={requested}
              quote={quote}
              presets={presetQuotes}
              showPrices={Boolean(file)}
              custom={customQuantity}
              onPickCustom={() => setCustomQuantity(true)}
              onPickSheets={(n) => {
                touch(4);
                setCustomQuantity(false);
                setSheetPick(n);
                setLabels(null);
                setFeedback({ kind: "idle" });
              }}
              onPickLabels={(n) => {
                touch(4);
                setSheetPick(null);
                setLabels(n);
                setFeedback({ kind: "idle" });
              }}
            />
          </StepCard>
        </fieldset>

        <LaserPrice
          variant="card"
          className={cn("lg:hidden", loadingEdit && "hidden")}
          {...priceProps}
        />
        {costsFx && !loadingEdit ? (
          <LaserCostBreakdown quote={quote} fx={costsFx} laser={laser} />
        ) : null}
      </div>
      {asset && file ? (
        <DesignReviewDialog
          open={reviewOpen}
          onOpenChange={setReviewOpen}
          label={
            <FittedLabel
              asset={asset}
              format={format}
              fit={fit}
              grayscale={gray}
              className="size-full"
              labelClassName="shadow-md"
            />
          }
          sheet={
            <FittedSheet
              asset={asset}
              format={format}
              fit={fit}
              grayscale={gray}
              className="size-full"
            />
          }
          sheetName="Hoja"
          facts={reviewFacts(format, print, fit, fitAuto, quote)}
          warnings={reviewWarnings(asset, format, fit, fitAuto, ratio, print)}
          confirmLabel={editing ? "Actualizar carrito" : "Agregar al carrito"}
          onConfirm={() => void addToCart()}
        />
      ) : null}
      {sample && file && asset ? (
        <PrintSampleDialog
          open={sampleOpen}
          onOpenChange={setSampleOpen}
          designSrc={asset.kind === "image" ? asset.src : null}
          fileName={asset.fileName}
          facts={[
            {
              label: "Formato",
              value: `${format.perSheet} por hoja · ${format.name} (${format.model})`,
            },
            { label: "Etiqueta", value: sizeText(format) },
            { label: "Impresión", value: LASER_PRINT_TEXT[print] },
            {
              label: "Ajuste",
              value: fitAuto ? FIT_AUTO_TEXT : FIT_MODES_TEXT[fit],
            },
            { label: "Etiquetas", value: count(requested) },
            {
              label: "Imprime",
              value: `${count(quote.sheets)} ${quote.sheets === 1 ? "hoja" : "hojas"}`,
            },
          ]}
          notices={sample.notices}
          adjustable={{ format, fit }}
          generate={async (adjust) => {
            const { buildLaserSampleFiles } =
              await import("@/lib/print/sample");
            return buildLaserSampleFiles({
              format,
              fit,
              print,
              adjust,
              design:
                asset.kind === "image"
                  ? {
                      format: asset.format,
                      bytes: new Uint8Array(await file.arrayBuffer()),
                      pdfBox: asset.pdfBox,
                    }
                  : null,
            });
          }}
        />
      ) : null}
    </div>
  );
}

const noopSubscribe = () => () => {};

/** Only when the design's shape differs from the label: how to place it. */
function FitChoice({
  asset,
  ratio,
  format,
  fit,
  grayscale,
  onFit,
  onHelp,
}: {
  asset: DesignAsset | null;
  ratio: number | null;
  format: LaserFormat;
  fit: FitMode;
  grayscale: boolean;
  onFit: (fit: FitMode) => void;
  /** Opens the size guide. */
  onHelp: () => void;
}) {
  if (!asset) return null;
  const size = sizeText(format);
  if (ratio === null) {
    return (
      <p
        className="text-sm font-medium text-amber-700 dark:text-amber-400"
        data-testid="fit-note"
      >
        No podemos medir tu archivo; revisa que mida {size}.
      </p>
    );
  }
  const direction = fitDirection(ratio, format);
  if (!direction) return null;
  return (
    <div
      className="bg-muted/40 space-y-3 rounded-xl border p-4 text-sm"
      data-testid="fit-note"
    >
      <p className="font-medium text-pretty">
        Tu diseño no tiene la misma forma que la etiqueta de {size}.
      </p>
      <p className="text-muted-foreground">
        Elige cómo acomodarlo, o{" "}
        <button
          type="button"
          onClick={onHelp}
          className="text-brand-ink font-medium underline-offset-4 hover:underline"
          data-testid="fit-help-link"
        >
          ¿Cómo ajusto mi diseño?
        </button>
      </p>
      <div
        role="radiogroup"
        aria-label="Cómo acomodar tu diseño"
        className="grid grid-cols-1 gap-2 sm:grid-cols-2"
      >
        {(["contain", "cover"] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={fit === mode}
            onClick={() => onFit(mode)}
            className={cn(
              "bg-card hover:border-foreground/30 focus-visible:ring-ring/50 flex items-center gap-3 rounded-lg border px-3 py-2 text-left outline-none focus-visible:ring-3",
              fit === mode &&
                "border-brand ring-brand/20 hover:border-brand ring-2",
            )}
          >
            <FittedLabel
              asset={asset}
              format={format}
              fit={mode}
              grayscale={grayscale}
              className="h-10 w-16 shrink-0"
            />
            <span className="min-w-0">
              <span className="block font-medium">{FIT_MODES_TEXT[mode]}</span>
              <span className="text-muted-foreground block text-xs">
                {fitOptionNote(mode, direction)}
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function PrintChoice({
  value,
  showPrices,
  quoteFor,
  onChange,
}: {
  value: LaserPrint;
  /** Prices only once there's a design. */
  showPrices: boolean;
  quoteFor: (print: LaserPrint) => LaserQuote;
  onChange: (print: LaserPrint) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Impresión"
      className="grid grid-cols-1 gap-3 min-[440px]:grid-cols-2"
    >
      {(["bw", "color"] as const).map((p) => {
        const selected = p === value;
        return (
          <button
            key={p}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(p)}
            data-testid={`laser-print-${p}`}
            className={cn(
              "bg-card hover:border-foreground/30 focus-visible:ring-ring/50 flex min-w-0 items-center gap-3 rounded-xl border p-3 text-left outline-none focus-visible:ring-3",
              selected &&
                "border-brand ring-brand/20 hover:border-brand ring-4",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "size-8 shrink-0 rounded-full border",
                p === "bw"
                  ? "bg-[linear-gradient(135deg,var(--foreground)_50%,var(--background)_50%)]"
                  : "bg-[conic-gradient(from_45deg,oklch(0.75_0.18_200),oklch(0.65_0.25_330),oklch(0.9_0.18_100),oklch(0.75_0.18_200))]",
              )}
            />
            <span className="min-w-0">
              <span className="block text-sm font-semibold">
                {LASER_PRINT_TEXT[p]}
              </span>
              {showPrices ? (
                <span className="text-muted-foreground block text-xs tabular-nums">
                  {/* The whole order at this quantity, job charge included. */}
                  {formatPrice(quoteFor(p).total)} · {count(quoteFor(p).sheets)}{" "}
                  hojas
                </span>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function LaserPrice({
  quote,
  hasDesign,
  onAdd,
  busyLabel,
  actionLabel,
  disabled,
  hint,
  footer,
  extra,
  variant,
  className,
}: {
  quote: LaserQuote;
  /** No price until there's a design (the button is off then too). */
  hasDesign: boolean;
  onAdd: () => void;
  busyLabel: string | null;
  actionLabel: string;
  disabled: boolean;
  /** Why the button is off (e.g. no design yet). */
  hint: string | null;
  footer: React.ReactNode;
  /** Beside the button (staff: test print files). */
  extra?: React.ReactNode;
  /** "bar" sits under the desktop preview; "card" ends the form on phones. */
  variant: "bar" | "card";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-4",
        variant === "bar"
          ? "bg-background px-5 py-4"
          : "bg-card rounded-2xl border p-4",
        className,
      )}
    >
      {hasDesign ? (
        <>
          <div className="basis-full space-y-1.5 border-b pb-3">
            <PriceLines
              parts={partsFromQuote(quote)}
              itemsLabel={`Etiquetas · ${count(quote.sheets)} hojas`}
            />
            <WaiverNote quote={quote} />
          </div>
          <div className="min-w-0 space-y-0.5">
            <p
              className="text-2xl font-semibold tracking-tight tabular-nums"
              data-testid="price-total"
            >
              {mxn.format(quote.total)}
            </p>
            <p className="text-muted-foreground text-xs text-pretty">
              Total con IVA · {unitMxn.format(quote.unitPrice)} por etiqueta
            </p>
          </div>
        </>
      ) : (
        <p
          className="text-muted-foreground min-w-0 text-sm text-pretty"
          data-testid="price-needs-design"
        >
          Sube tu diseño para ver el precio.
        </p>
      )}
      {/* The card (phones) gives the button the full width: the main action,
          easy to tap. */}
      <div
        className={cn("flex flex-wrap gap-2", variant === "card" && "w-full")}
      >
        {extra}
        <Button
          size="lg"
          className={variant === "card" ? "flex-1" : undefined}
          disabled={Boolean(busyLabel) || disabled}
          onClick={onAdd}
        >
          {busyLabel ? (
            <Loader2Icon aria-hidden className="motion-safe:animate-spin" />
          ) : null}
          {busyLabel ?? actionLabel}
        </Button>
      </div>
      <div className="basis-full">
        {hint && !busyLabel ? (
          <p className="text-muted-foreground text-sm">{hint}</p>
        ) : (
          footer
        )}
      </div>
    </div>
  );
}

/** Covers the preview (and the desktop price bar) while a design loads. */
function EditLoadingOverlay() {
  return (
    <div
      aria-hidden
      className="bg-background absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 rounded-2xl p-6 text-center lg:rounded-none"
    >
      <Loader2Icon
        aria-hidden
        className="text-muted-foreground size-8 motion-safe:animate-spin"
      />
      <p className="font-medium">Cargando tu diseño…</p>
      <p className="text-muted-foreground max-w-xs text-sm">
        Los archivos grandes pueden tardar unos segundos.
      </p>
    </div>
  );
}

/** Stands in for the options and price while a design loads. */
function EditLoadingSkeleton() {
  return (
    <div aria-hidden className="space-y-4">
      {["h-28", "h-48", "h-20", "h-24", "h-16"].map((height, i) => (
        <div
          key={i}
          className={cn(
            "bg-muted rounded-xl motion-safe:animate-pulse",
            height,
          )}
        />
      ))}
    </div>
  );
}
