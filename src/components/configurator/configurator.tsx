"use client";

import { Loader2Icon } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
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
import { cn } from "@/lib/utils";
import { MAX_LINES } from "@/lib/cart/types";
import type { DesignFileRef } from "@/lib/cart/kinds/digital-label";
import {
  uploadDesignFile,
  uploadErrorMessage,
} from "@/lib/design-files/upload";
import type { ExchangeRate } from "@/lib/fx/banxico";
import { OptionsPanel } from "./options-panel";
import type { DigitalSettings } from "@/lib/settings/schema";
import type { LabelConfig } from "@/lib/configurator/types";
import { printLayout, type PrintLayout } from "@/lib/print/line-layout";
import { originalPlanilla, withPlanilla } from "@/lib/print/planilla-adjust";
import { PreviewPanel } from "./preview-panel";
import { PricePill, PriceSummary } from "./price-summary";
import {
  PrintSampleButton,
  PrintSampleDialog,
  useIsStaff,
} from "@/components/print-sample/print-sample-dialog";
import {
  LAMINATES,
  MATERIALS,
  SHAPES,
  findChoice,
} from "@/lib/configurator/options";
import type { Quote } from "@/lib/configurator/pricing";
import { isLowResolution } from "@/lib/design-file/check-file";
import { frameWidthText } from "@/lib/design-file/blank-border";
import type { DesignAsset } from "@/lib/design-file/types";
import {
  DesignReviewDialog,
  type ReviewFact,
} from "@/components/design-review/design-review-dialog";
import { useWhiteFrame } from "./file-drop";
import { PreviewStage } from "./preview-stage";
import { SheetPreview } from "./sheet-preview";
import { DESIGN_REVIEW } from "@/lib/label-kinds";
import { formatLength } from "@/lib/configurator/units";
import { digitalSampleFacts } from "@/lib/print/sample-facts";
import type { DigitalPreset } from "@/lib/configurator/preset";
import { useConfigurator } from "./use-configurator";
import { useEditLine, type EditSource } from "./use-edit-line";

// Loaded only when costs are shown, so customers' bundles never carry it.
const CostBreakdown = dynamic(() =>
  import("./cost-breakdown").then((m) => m.CostBreakdown),
);

interface ConfiguratorProps {
  fx: ExchangeRate;
  /** Saved margins the quote is priced with. */
  digital: DigitalSettings;
  /** Internal cost breakdown; the page sets it only when ENV=local. */
  showCosts?: boolean;
  /** Page heading: above the preview on phones, atop the options on desktop. */
  intro?: React.ReactNode;
  /** Cart line to edit (?editar=), or a past order's line to order again
   *  (?pedido=&linea=). */
  editSource?: EditSource;
  /** Options to start with (a use page's link, ?material=&acabado=&forma=). */
  preset?: DigitalPreset;
}

export function Configurator({
  fx,
  digital,
  showCosts = false,
  intro,
  editSource,
  preset,
}: ConfiguratorProps) {
  const {
    state,
    dispatch,
    uploadFile,
    quote,
    cheaper,
    lostToMarks,
    file,
    restore,
  } = useConfigurator(fx.mxnPerUsd, digital, editSource ? undefined : preset);
  // Stable across renders, so the loader runs once per source.
  const sourceKey = editSource
    ? editSource.from === "cart"
      ? `cart:${editSource.lineId}`
      : `order:${editSource.orderId}:${editSource.position}`
    : "";
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by value
  const source = useMemo(() => editSource, [sourceKey]);
  const edit = useEditLine(source, restore);
  const reordering = editSource?.from === "order";
  const router = useRouter();
  const { add, replace, items, status } = useCart();
  const [uploadLabel, setBusyLabel] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<AddFeedbackState>({ kind: "idle" });

  // The options stay locked while an edited design loads, too.
  const busyLabel =
    uploadLabel ?? (edit.status === "loading" ? "Cargando tu diseño…" : null);
  const busy = busyLabel !== null;
  // Editing a cart line (not ordering a past one again).
  const editing = edit.status === "ready" && edit.lineId !== null;
  // While a cart line's file downloads, the configurator still holds the
  // sample design and default price: cover them instead of showing them.
  const loadingEdit = edit.status === "loading";
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

  // No price and no add until there's a design to print.
  const hasDesign = Boolean(state.asset && file);

  // Staff: test print files from the form's values, without an order.
  const isStaff = useIsStaff();
  const [sampleOpen, setSampleOpen] = useState(false);
  const sampleAsset = state.asset;
  const sample =
    isStaff && sampleAsset && file
      ? digitalSampleFacts(state.config, digital, {
          format: sampleAsset.format,
          readable: sampleAsset.kind === "image",
        })
      : null;
  // Without a design the dialog unmounts: never let it reopen by itself.
  if (!sample && sampleOpen) setSampleOpen(false);
  const sampleButton = isStaff ? (
    <PrintSampleButton
      onClick={() => setSampleOpen(true)}
      disabled={!hasDesign || !quote.fits || busy}
    />
  ) : null;

  const addToCart = async () => {
    const asset = state.asset;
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
    setBusyLabel("Subiendo diseño…");
    try {
      const designFileId =
        edit.status === "ready" && file === edit.file
          ? edit.designFileId
          : await uploadDesignFile(file, asset, (pct) =>
              setBusyLabel(`Subiendo diseño… ${Math.round(pct)}%`),
            );
      const design: DesignFileRef = {
        designFileId,
        fileName: asset.fileName,
        format: asset.format,
      };
      const input = {
        kind: "digital-label" as const,
        config: { ...state.config, design },
        quantity: 1,
      };
      const editedLine = edit.status === "ready" ? edit.lineId : null;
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
      setBusyLabel(null);
    }
  };
  // "Revisa tu diseño" comes before the upload and the add.
  const [reviewOpen, setReviewOpen] = useState(false);
  const frame = useWhiteFrame(
    state.asset,
    state.config.widthIn,
    state.config.heightIn,
  );
  // Without a design the dialog unmounts: never let it reopen by itself.
  if (!(state.asset && file) && reviewOpen) setReviewOpen(false);
  const requestAdd = () => {
    // A replacement design still loading: adding now would add the old one.
    if (state.loadingFile) return;
    const cartReady =
      status === "ready" && (editing || items.length < MAX_LINES);
    if (state.asset && file && cartReady) setReviewOpen(true);
    // No design, or a full or loading cart: say so before any review.
    else void addToCart();
  };

  const cardRef = useRef<HTMLDivElement>(null);
  // Start "in view" so the pill doesn't flash before the observer reports.
  const [cardInView, setCardInView] = useState(true);

  // Phones: the pill shows the total until the price card is (nearly) fully
  // on screen, so the total is never out of sight in both places at once.
  useEffect(() => {
    const card = cardRef.current;
    if (!card || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => setCardInView(entry.intersectionRatio >= 0.9),
      { threshold: [0, 0.9] },
    );
    observer.observe(card);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="mx-auto grid w-full max-w-7xl flex-1 gap-6 p-4 lg:grid-cols-[1.4fr_1fr] lg:gap-8 lg:p-8">
      {intro ? <div className="lg:col-start-2">{intro}</div> : null}
      <div className="relative flex flex-col lg:sticky lg:top-[calc(var(--header-h)+2rem)] lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:h-[calc(100svh-var(--header-h)-4rem)] lg:overflow-hidden lg:rounded-2xl lg:border">
        {/* Under the loading cover nothing may take focus (e.g. "Ver en 3D"). */}
        <div className="contents" inert={loadingEdit}>
          <PreviewPanel
            state={state}
            dispatch={dispatch}
            layout={quote.layout}
            className="h-[45vh] lg:h-auto lg:min-h-0 lg:flex-1 lg:rounded-none lg:border-0"
          />
          <PriceSummary
            variant="bar"
            className="hidden border-t lg:flex"
            quote={quote}
            hasDesign={hasDesign}
            onAdd={requestAdd}
            busyLabel={busyLabel}
            actionLabel={editing ? "Actualizar carrito" : undefined}
            disabled={status === "loading" || state.loadingFile}
            footer={<AddFeedback state={feedback} />}
            extra={sampleButton}
          />
        </div>
        {loadingEdit ? <EditLoadingOverlay /> : null}
      </div>
      <div className="flex flex-col gap-4 lg:col-start-2">
        {/* Always mounted, filled after hydration, so screen readers
            announce the change. */}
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
                Cambia la cantidad, el material o lo que quieras y agrégalo al
                carrito.
              </p>
            </div>
            {editSource?.from === "order" ? (
              <Link
                href={`/pedido/${editSource.orderId}`}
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
              href="/etiquetas-para-productos"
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
          className={cn("min-w-0 transition-opacity", busy && "opacity-60")}
        >
          <OptionsPanel
            state={state}
            dispatch={dispatch}
            onFile={(file) => {
              if (!busy) uploadFile(file);
            }}
            quote={quote}
            // Both are empty until there's a design (use-configurator.ts).
            cheaper={cheaper}
            lostToMarks={lostToMarks}
          />
        </fieldset>
        <PriceSummary
          ref={cardRef}
          variant="card"
          className={cn("lg:hidden", loadingEdit && "hidden")}
          quote={quote}
          hasDesign={hasDesign}
          onAdd={requestAdd}
          busyLabel={busyLabel}
          actionLabel={editing ? "Actualizar carrito" : undefined}
          disabled={status === "loading" || state.loadingFile}
          footer={<AddFeedback state={feedback} />}
          extra={sampleButton}
        />
        {showCosts && !loadingEdit ? (
          <CostBreakdown
            config={state.config}
            quote={quote}
            fx={fx}
            digital={digital}
          />
        ) : null}
      </div>
      <PricePill
        className={cn("lg:hidden", loadingEdit && "hidden")}
        quote={quote}
        hasDesign={hasDesign}
        visible={!cardInView}
        onClick={() =>
          cardRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "center",
          })
        }
      />
      {state.asset && file ? (
        <DesignReviewDialog
          open={reviewOpen}
          onOpenChange={setReviewOpen}
          label={
            <PreviewStage
              config={state.config}
              asset={state.asset}
              showGuides={false}
            />
          }
          sheet={
            <SheetPreview
              config={state.config}
              asset={state.asset}
              layout={quote.layout}
              showGuides={false}
            />
          }
          sheetName="Planilla"
          facts={reviewFacts(state.config, quote)}
          warnings={reviewWarnings(state.asset, state.config, frame)}
          confirmLabel={editing ? "Actualizar carrito" : "Agregar al carrito"}
          onConfirm={() => void addToCart()}
        />
      ) : null}
      {sample && sampleAsset && file ? (
        <PrintSampleDialog
          open={sampleOpen}
          onOpenChange={setSampleOpen}
          designSrc={sampleAsset.kind === "image" ? sampleAsset.src : null}
          fileName={sampleAsset.fileName}
          facts={(planilla) => {
            const adjust = planilla ?? originalPlanilla(digital);
            return sampleFacts(
              state.config,
              printLayout(state.config, withPlanilla(digital, adjust)),
              adjust.bleedMm,
            );
          }}
          notices={sample.notices}
          planillaAdjustable={{ config: state.config, digital }}
          generate={async (_adjust, planilla) => {
            const { buildDigitalSampleFiles } =
              await import("@/lib/print/sample");
            return buildDigitalSampleFiles({
              config: state.config,
              digital,
              adjust: planilla ?? undefined,
              design:
                sampleAsset.kind === "image"
                  ? {
                      format: sampleAsset.format,
                      bytes: new Uint8Array(await file.arrayBuffer()),
                      pdfBox: sampleAsset.pdfBox,
                    }
                  : null,
            });
          }}
        />
      ) : null}
    </div>
  );
}

const count = (n: number) => n.toLocaleString("es-MX");
const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
});

/** "Revisa tu diseño": what the customer chose, in their own unit. */
function reviewFacts(config: LabelConfig, quote: Quote): ReviewFact[] {
  const size =
    config.shape === "circle"
      ? `Ø ${formatLength(config.widthIn, config.unit)}`
      : `${formatLength(config.widthIn, config.unit)} × ${formatLength(config.heightIn, config.unit)}`;
  return [
    {
      label: "Material y acabado",
      value: `${findChoice(MATERIALS, config.material).label} · ${findChoice(LAMINATES, config.laminate).label}`,
    },
    {
      label: "Forma y tamaño",
      value: `${findChoice(SHAPES, config.shape).label} · ${size}`,
    },
    {
      label: "Cantidad",
      value: DESIGN_REVIEW.quantity(
        quote.labelsDelivered,
        quote.sheets,
        "planilla",
      ),
    },
    { label: "Total con IVA", value: mxn.format(quote.total) },
  ];
}

/** "Revisa tu diseño": the problems the upload step already pointed out. */
function reviewWarnings(
  asset: DesignAsset,
  config: LabelConfig,
  frame: { min: number; max: number } | null,
): string[] {
  const text = DESIGN_REVIEW.warnings;
  if (asset.kind === "placeholder") return [text.noPreview];
  const warnings: string[] = [];
  if (frame) warnings.push(text.whiteFrame(frameWidthText(frame)));
  if (isLowResolution(asset, config.widthIn, config.heightIn, "cover")) {
    warnings.push(text.lowResolution);
  }
  if ((asset.pageCount ?? 1) > 1) warnings.push(text.pdfPages);
  return warnings;
}

/** The confirm step's rows: what the planilla and cut file will hold. */
function sampleFacts(
  config: LabelConfig,
  layout: PrintLayout,
  bleedMm: number,
): { label: string; value: string }[] {
  const name = (list: readonly { id: string; label: string }[], id: string) =>
    list.find((c) => c.id === id)?.label ?? id;
  const size =
    config.shape === "circle"
      ? `Ø ${formatLength(config.widthIn, "in")}`
      : `${formatLength(config.widthIn, "in")} × ${formatLength(config.heightIn, "in")}`;
  return [
    { label: "Material", value: name(MATERIALS, config.material) },
    { label: "Laminado", value: name(LAMINATES, config.laminate) },
    { label: "Forma", value: name(SHAPES, config.shape) },
    { label: "Tamaño", value: size },
    { label: "Etiquetas", value: count(config.labels) },
    { label: "Por planilla", value: count(layout.perSheet) },
    {
      label: "Imprime",
      value: `${count(layout.sheets)} ${layout.sheets === 1 ? "planilla" : "planillas"}`,
    },
    {
      label: "Orientación",
      value: layout.orientation === "portrait" ? "Vertical" : "Horizontal",
    },
    { label: "Sangrado", value: `${bleedMm} mm` },
  ];
}

const noopSubscribe = () => () => {};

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
      {["h-28", "h-20", "h-20", "h-24", "h-16"].map((height, i) => (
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
