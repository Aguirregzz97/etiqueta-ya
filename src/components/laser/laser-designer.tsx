"use client";

import { DownloadIcon, Loader2Icon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import {
  AddFeedback,
  type AddFeedbackState,
} from "@/components/cart/add-feedback";
import { CART_MESSAGES, useCart } from "@/components/cart/cart-provider";
import { FileDrop } from "@/components/configurator/file-drop";
import { StepCard, type StepStatus } from "@/components/configurator/step-card";
import type { EditSource } from "@/components/configurator/use-edit-line";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { DesignFileRef } from "@/lib/cart/kinds/digital-label";
import { LASER_PRINT_TEXT } from "@/lib/cart/kinds/laser-label";
import { MAX_LINES } from "@/lib/cart/types";
import { formatPrice } from "@/lib/catalog/products";
import { parseLabelCount } from "@/lib/configurator/label-count";
import { MAX_LABELS } from "@/lib/configurator/options";
import { checkFile, type FileError } from "@/lib/design-file/check-file";
import { loadDesign } from "@/lib/design-file/load-design";
import type { DesignAsset } from "@/lib/design-file/types";
import { uploadDesignFile } from "@/lib/design-files/upload";
import {
  bestFormatId,
  designRatioOf,
  fitSentence,
  formatRatio,
  matchesRatio,
  type FitMode,
} from "@/lib/laser/fit";
import { FIT_MODES_TEXT } from "@/lib/laser/fit-text";
import {
  formatSize,
  laserFormats,
  type LaserFormat,
  type LaserFormatId,
} from "@/lib/laser/formats";
import {
  minPrintedSheets,
  quoteLaserLabels,
  type LaserPrint,
  type LaserQuote,
} from "@/lib/laser/pricing";
import type { LaserSettings } from "@/lib/settings/schema";
import { cn } from "@/lib/utils";
import { FormatPicker } from "./format-picker";
import { FittedLabel, FittedSheet } from "./label-preview";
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

function revoke(asset: DesignAsset | null) {
  if (asset?.kind === "image") URL.revokeObjectURL(asset.src);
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
  /** From ?formato=; counts as the customer's choice. */
  initialFormatId?: LaserFormatId;
  /** Cart line to edit (?editar=), or a past order's line (?pedido=&linea=). */
  source?: EditSource;
}

export function LaserDesigner({
  mxnPerUsd,
  laser,
  initialFormatId,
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
  // Once the customer (or the URL, or a reopened line) picks a format, an
  // upload no longer switches it to the best match. A ref, so a pick made
  // while a file is still loading wins over that load.
  const formatPicked = useRef(Boolean(initialFormatId || sourceProp));
  const [fit, setFit] = useState<FitMode>("contain");
  const [print, setPrint] = useState<LaserPrint>("bw");
  // null: the customer hasn't typed a count, so it follows the format's
  // minimum (switching to carta must not turn 1,000 labels into 1,000 sheets).
  const [labels, setLabels] = useState<number | null>(null);
  const [view, setView] = useState<"label" | "sheet">("label");
  const [uploadLabel, setUploadLabel] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<AddFeedbackState>({ kind: "idle" });
  const [touched, setTouched] = useState<ReadonlySet<Step>>(() => new Set());
  const [loaded, setLoaded] = useState<LaserSource | null>(null);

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
    setFile(s.file);
    setAsset(s.asset);
    setFileError(null);
    setLoadingFile(false);
    setFormatId(s.config.formatId as LaserFormatId);
    setPrint(s.config.print);
    setFit(s.config.fit);
    setLabels(s.config.labels);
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
  const minimumLabels = minPrintedSheets(formatId) * format.perSheet;
  const requested = labels ?? minimumLabels;
  const quote = quoteLaserLabels(
    { formatId, print, labels: requested },
    mxnPerUsd,
    laser,
  );

  const touch = (step: Step) =>
    setTouched((prev) => (prev.has(step) ? prev : new Set(prev).add(step)));
  const lastTouched = Math.max(0, ...touched);
  const isDone = (step: Step) =>
    step === 1 ? asset !== null : touched.has(step) || lastTouched > step;
  const active = STEPS.find((step) => !isDone(step));
  const stepStatus = (step: Step): StepStatus =>
    isDone(step) ? "done" : step === active ? "active" : "idle";

  const onFile = async (next: File) => {
    if (busy) return;
    const check = checkFile(next.name, next.size);
    if (!check.ok) {
      setFileError(check.error);
      return;
    }
    const id = ++latestUpload.current;
    setFileError(null);
    setLoadingFile(true);
    const nextAsset = await loadDesign(next, check.format);
    if (id !== latestUpload.current) {
      revoke(nextAsset);
      return;
    }
    setLoadingFile(false);
    setAsset(nextAsset);
    setFile(next);
    setFeedback({ kind: "idle" });
    const nextRatio = designRatioOf(nextAsset);
    if (!formatPicked.current && nextRatio !== null) {
      setFormatId(bestFormatId(nextRatio));
    }
  };

  const selectFormat = (id: LaserFormatId) => {
    setFormatId(id);
    formatPicked.current = true;
    setFeedback({ kind: "idle" });
    // Keep any other query params (e.g. ?editar=, utm_*).
    const params = new URLSearchParams(window.location.search);
    params.set("formato", id);
    // History API only: router.replace would re-render this dynamic page on
    // the server (and could re-read the exchange rate) on every click.
    window.history.replaceState(null, "", `${pathname}?${params.toString()}`);
  };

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
        config: { formatId, print, fit, labels: requested, design },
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
    } catch {
      setFeedback({
        kind: "error",
        message: "No pudimos subir tu diseño. Intenta de nuevo.",
      });
    } finally {
      setUploadLabel(null);
    }
  };

  const priceProps = {
    quote,
    onAdd: () => void addToCart(),
    busyLabel,
    actionLabel: editing ? "Actualizar carrito" : "Agregar al carrito",
    // A replacement file still loading: adding now would add the old one.
    disabled: !file || loadingFile || status === "loading",
    hint: !file ? "Sube tu diseño para continuar." : null,
    footer: <AddFeedback state={feedback} />,
  };

  return (
    <div className="mx-auto grid w-full max-w-7xl flex-1 gap-6 p-4 lg:grid-cols-[1.4fr_1fr] lg:gap-8 lg:p-8">
      <header className="space-y-2 lg:col-start-2">
        <p className="rise-in text-brand-ink text-sm font-semibold tracking-wide uppercase">
          Impresas en Monterrey
        </p>
        <h1
          className="rise-in text-3xl font-semibold tracking-tight text-balance sm:text-4xl"
          style={{ "--i": 1 } as CSSProperties}
        >
          Etiquetas láser personalizadas
        </h1>
        <p
          className="rise-in text-muted-foreground max-w-2xl text-pretty"
          style={{ "--i": 2 } as CSSProperties}
        >
          Sube tu diseño, elige el tamaño y lo imprimimos en hojas carta, en
          blanco y negro o a color.
        </p>
      </header>

      <div className="relative flex flex-col lg:sticky lg:top-[calc(var(--header-h)+2rem)] lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:h-[calc(100svh-var(--header-h)-4rem)] lg:overflow-hidden lg:rounded-2xl lg:border">
        <div className="contents" inert={loadingEdit}>
          <div className="bg-muted/30 relative h-[45vh] min-h-72 overflow-hidden rounded-2xl border bg-[radial-gradient(var(--border)_1px,transparent_1px)] [background-size:18px_18px] lg:h-auto lg:min-h-0 lg:flex-1 lg:rounded-none lg:border-0">
            <div className="absolute inset-x-6 top-16 bottom-14 lg:inset-x-12 lg:top-20 lg:bottom-16">
              {view === "label" ? (
                <FittedLabel
                  asset={asset}
                  format={format}
                  fit={fit}
                  className="size-full"
                  labelClassName="shadow-md"
                />
              ) : (
                <FittedSheet
                  asset={asset}
                  format={format}
                  fit={fit}
                  className="size-full"
                />
              )}
            </div>
            <div
              role="group"
              aria-label="Vista previa"
              className="bg-background/80 absolute top-3 left-3 flex gap-0.5 rounded-full border p-0.5 shadow-sm backdrop-blur"
            >
              {(["label", "sheet"] as const).map((m) => (
                <Button
                  key={m}
                  type="button"
                  size="sm"
                  variant={view === m ? "default" : "ghost"}
                  className="rounded-full px-3"
                  aria-pressed={view === m}
                  onClick={() => setView(m)}
                >
                  {m === "label" ? "Etiqueta" : "Hoja"}
                </Button>
              ))}
            </div>
            <p
              className="bg-background/80 absolute bottom-3 left-3 rounded-full border px-3 py-1.5 text-xs tabular-nums shadow-sm backdrop-blur"
              data-testid="preview-caption"
            >
              {view === "label"
                ? `${sizeText(format)} · ${format.perSheet} por hoja`
                : `Hoja carta · ${format.perSheet} ${format.perSheet === 1 ? "etiqueta" : "etiquetas"}`}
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
              href="/etiquetas-laser"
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
              marginIn={0}
              onFile={(f) => void onFile(f)}
            />
          </StepCard>

          <StepCard
            step={2}
            title="Elige tu etiqueta"
            status={stepStatus(2)}
            summary={`${sizeText(format)} · ${format.perSheet} por hoja`}
          >
            <FormatPicker
              formats={formats}
              asset={asset}
              ratio={ratio}
              fit={fit}
              value={formatId}
              onChange={(id) => {
                touch(2);
                selectFormat(id);
              }}
            />
            <FitNote
              asset={asset}
              ratio={ratio}
              format={format}
              fit={fit}
              onFit={(next) => {
                touch(2);
                setFit(next);
              }}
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
              minimumLabels={minimumLabels}
              quote={quote}
              onChange={(n) => {
                touch(4);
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
      </div>
    </div>
  );
}

const noopSubscribe = () => () => {};

/** What shape the design should have, and what happens when it doesn't. */
function FitNote({
  asset,
  ratio,
  format,
  fit,
  onFit,
}: {
  asset: DesignAsset | null;
  ratio: number | null;
  format: LaserFormat;
  fit: FitMode;
  onFit: (fit: FitMode) => void;
}) {
  const size = sizeText(format);
  const matches =
    ratio !== null &&
    matchesRatio(ratio, format.labelWidthIn / format.labelHeightIn);
  const template = `/api/laser/plantilla/${format.id}`;
  return (
    <div
      className="bg-muted/40 space-y-3 rounded-xl border p-4 text-sm"
      data-testid="fit-note"
    >
      <p className="text-pretty">
        Lo ideal es un diseño de <strong>{size}</strong> (proporción{" "}
        {formatRatio(format.labelWidthIn, format.labelHeightIn)}).
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <a
          href={template}
          download
          className="text-brand-ink inline-flex items-center gap-1.5 font-medium underline-offset-4 hover:underline"
        >
          <DownloadIcon aria-hidden className="size-4" />
          Descargar plantilla PDF
        </a>
        <a
          href={`${template}?tipo=png`}
          download
          className="text-brand-ink font-medium underline-offset-4 hover:underline"
        >
          PNG
        </a>
      </div>
      <p className="text-muted-foreground text-pretty">
        ¿Prefieres imprimirlas tú?{" "}
        <Link
          href={`/hojas-laser?formato=${format.id}`}
          className="text-brand-ink font-medium underline-offset-4 hover:underline"
          data-testid="blank-sheets-link"
        >
          Compra las hojas en blanco de este formato
        </Link>
      </p>
      {asset ? (
        ratio !== null ? (
          <div className="space-y-3 border-t pt-3">
            <p
              className={cn(
                "font-medium text-pretty",
                matches
                  ? "text-emerald-700 dark:text-emerald-400"
                  : "text-amber-700 dark:text-amber-400",
              )}
              data-testid="fit-sentence"
            >
              {fitSentence(ratio, format, fit)}
            </p>
            {!matches ? (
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
                      "bg-card hover:border-foreground/30 focus-visible:ring-ring/50 rounded-lg border px-3 py-2 text-left outline-none focus-visible:ring-3",
                      fit === mode &&
                        "border-brand ring-brand/20 hover:border-brand ring-2",
                    )}
                  >
                    <span className="block font-medium">
                      {FIT_MODES_TEXT[mode]}
                    </span>
                    <span className="text-muted-foreground block text-xs">
                      {mode === "contain"
                        ? "Se ve todo tu diseño; sobra papel en blanco."
                        : "Cubre toda la etiqueta; se pierde la orilla."}
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <p className="border-t pt-3 font-medium text-amber-700 dark:text-amber-400">
            No podemos medir tu archivo; revisa que mida {size}.
          </p>
        )
      ) : null}
    </div>
  );
}

function PrintChoice({
  value,
  quoteFor,
  onChange,
}: {
  value: LaserPrint;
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
              <span className="text-muted-foreground block text-xs tabular-nums">
                {formatPrice(quoteFor(p).sheetPriceMxn)} por hoja
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * The label count. Render with a key built from the request and the format,
 * so the draft resets when either changes elsewhere.
 */
function LaserQuantity({
  requested,
  minimumLabels,
  quote,
  onChange,
}: {
  requested: number;
  minimumLabels: number;
  quote: LaserQuote;
  onChange: (labels: number) => void;
}) {
  const [draft, setDraft] = useState(count(requested));
  const [dirty, setDirty] = useState(false);
  const [overCap, setOverCap] = useState(false);
  const overCapId = useId();
  const minimumId = useId();
  const showMinimum = requested < minimumLabels;

  const commit = () => {
    const result = parseLabelCount(draft);
    setDirty(false);
    if (result.ok) {
      setOverCap(false);
      setDraft(count(result.value));
      // A bare focus and blur keeps the stored request.
      if (dirty) onChange(result.value);
    } else {
      setOverCap(result.reason === "over-cap");
      setDraft(count(requested));
    }
  };

  return (
    <div className="space-y-2">
      <label htmlFor="laser-labels-input" className="text-xs font-medium">
        ¿Cuántas etiquetas necesitas?
      </label>
      <Input
        id="laser-labels-input"
        aria-label="Cantidad de etiquetas"
        aria-describedby={
          [overCap ? overCapId : null, showMinimum ? minimumId : null]
            .filter(Boolean)
            .join(" ") || undefined
        }
        inputMode="numeric"
        className="tabular-nums"
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          setDirty(true);
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
        }}
      />
      {overCap ? (
        <p
          id={overCapId}
          className="text-xs text-amber-700 dark:text-amber-400"
        >
          Para más de {count(MAX_LABELS)} etiquetas, contáctanos para una
          cotización.
        </p>
      ) : null}
      {showMinimum ? (
        <p
          id={minimumId}
          className="text-xs text-amber-700 dark:text-amber-400"
          data-testid="laser-minimum"
        >
          Mínimo {count(quote.minimumSheets)} hojas ({count(minimumLabels)}{" "}
          etiquetas)
        </p>
      ) : null}
      <p
        className="text-muted-foreground text-xs"
        aria-live="polite"
        data-testid="laser-quantity-summary"
      >
        Te entregamos <strong>{count(quote.labelsDelivered)}</strong> etiquetas
        en <strong>{count(quote.sheets)}</strong> hojas
      </p>
    </div>
  );
}

function LaserPrice({
  quote,
  onAdd,
  busyLabel,
  actionLabel,
  disabled,
  hint,
  footer,
  variant,
  className,
}: {
  quote: LaserQuote;
  onAdd: () => void;
  busyLabel: string | null;
  actionLabel: string;
  disabled: boolean;
  /** Why the button is off (e.g. no design yet). */
  hint: string | null;
  footer: React.ReactNode;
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
      <div className="min-w-0 space-y-0.5">
        <p
          className="text-2xl font-semibold tracking-tight tabular-nums"
          data-testid="price-total"
        >
          {mxn.format(quote.total)}
        </p>
        <p className="text-muted-foreground text-xs text-pretty">
          {unitMxn.format(quote.unitPrice)} por etiqueta · {count(quote.sheets)}{" "}
          hojas · IVA incluido
        </p>
      </div>
      <Button
        size="lg"
        disabled={Boolean(busyLabel) || disabled}
        onClick={onAdd}
      >
        {busyLabel ? (
          <Loader2Icon aria-hidden className="motion-safe:animate-spin" />
        ) : null}
        {busyLabel ?? actionLabel}
      </Button>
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
