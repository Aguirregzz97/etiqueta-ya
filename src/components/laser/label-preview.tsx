"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { downscaledUrl, previewLevel } from "@/lib/design-file/downscale";
import type { DesignAsset } from "@/lib/design-file/types";
import type { FitMode } from "@/lib/laser/fit";
import {
  LETTER_IN,
  labelRects,
  prettyInches,
  type LaserFormat,
} from "@/lib/laser/formats";
import { FileIcon, ImagePlusIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** The design inside one label, as it will print (contain = whole, cover = cropped). */
export function LabelArt({
  asset,
  format,
  fit,
  className,
  style,
  showPlaceholderText = true,
}: {
  asset: DesignAsset | null;
  format: LaserFormat;
  fit: FitMode;
  className?: string;
  style?: CSSProperties;
  /** Off for the tiny labels of the sheet view. */
  showPlaceholderText?: boolean;
}) {
  return (
    <div
      className={cn(
        "bg-paper border-paper-foreground/15 @container relative overflow-hidden border shadow-xs",
        // Tiny empty labels on the sheet: a faint tint so the grid shows.
        !asset && !showPlaceholderText && "bg-brand/[0.07]",
        className,
      )}
      style={{
        aspectRatio: `${format.labelWidthIn} / ${format.labelHeightIn}`,
        borderRadius: format.cornerRadiusIn > 0 ? 6 : 2,
        ...style,
      }}
    >
      {asset?.kind === "image" ? (
        // eslint-disable-next-line @next/next/no-img-element -- local object URL
        <img
          src={asset.src}
          alt=""
          className="size-full"
          style={{ objectFit: fit }}
          draggable={false}
        />
      ) : showPlaceholderText ? (
        <LabelPlaceholder
          wide={format.labelWidthIn / format.labelHeightIn > 1.6}
          text={asset ? asset.format.toUpperCase() : "Tu diseño"}
          file={Boolean(asset)}
        />
      ) : null}
    </div>
  );
}

/**
 * A label as large as it can be inside its box (the box needs a definite
 * width and height), keeping the label's proportion.
 */
export function FittedLabel({
  asset,
  format,
  fit,
  className,
  labelClassName,
}: {
  asset: DesignAsset | null;
  format: LaserFormat;
  fit: FitMode;
  className?: string;
  labelClassName?: string;
}) {
  const ratio = format.labelWidthIn / format.labelHeightIn;
  return (
    <div
      className={cn("flex items-center justify-center", className)}
      style={{ containerType: "size" }}
    >
      <LabelArt
        asset={asset}
        format={format}
        fit={fit}
        className={labelClassName}
        style={{ width: `min(100cqw, ${ratio} * 100cqh)` }}
      />
    </div>
  );
}

/**
 * `src`, or a copy shrunk for drawing at `neededPx` (the image's longest side
 * on screen, in device pixels): the original until the copy is ready.
 */
function useSharpSrc(src: string | null, neededPx: number): string | null {
  const level = src ? previewLevel(neededPx) : null;
  const [made, setMade] = useState<{ key: string; url: string | null }>();
  const key = `${src}@${level}`;
  useEffect(() => {
    if (!src || level === null) return;
    let live = true;
    void downscaledUrl(src, level).then((url) => {
      if (live) setMade({ key, url });
    });
    return () => {
      live = false;
    };
  }, [src, level, key]);
  return made?.key === key && made.url ? made.url : src;
}

function subscribeDpr(onChange: () => void) {
  // Zoom or another screen changes the ratio; re-subscribe at each value.
  let query: MediaQueryList | null = null;
  const listen = () => {
    query?.removeEventListener("change", listen);
    query = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    query.addEventListener("change", listen);
    onChange();
  };
  query = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
  query.addEventListener("change", listen);
  return () => query?.removeEventListener("change", listen);
}

/** Device pixels per CSS pixel, kept current across zoom and screens. */
function useDevicePixelRatio(): number {
  return useSyncExternalStore(
    subscribeDpr,
    () => window.devicePixelRatio || 1,
    () => 1,
  );
}

/** The element's width in CSS pixels (0 until measured). */
function useWidth<T extends Element>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry.contentRect.width),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/**
 * The longest side, in device pixels, that an image is drawn at inside a
 * w × h label at `pxPerIn` (0 when unknown).
 */
function neededImagePx(
  image: { widthPx: number; heightPx: number } | null,
  w: number,
  h: number,
  pxPerIn: number,
  fit: FitMode,
): number {
  if (!image || image.widthPx <= 0 || image.heightPx <= 0) return 0;
  const sx = (w * pxPerIn) / image.widthPx;
  const sy = (h * pxPerIn) / image.heightPx;
  const scale = fit === "cover" ? Math.max(sx, sy) : Math.min(sx, sy);
  return Math.max(image.widthPx, image.heightPx) * scale;
}

/** Room around the sheet for its measures, in inches. */
const SHEET_PAD = { top: 1.15, right: 0.85, bottom: 0.2, left: 0.8 };
const DIM_FONT = 0.27;

/**
 * A dimension line in SVG units: ticks at both ends and the measure beside
 * it (above a horizontal line; before or after a vertical one, turned).
 */
function Dimension({
  x1,
  y1,
  x2,
  y2,
  label,
  fontSize,
  tone,
  textSide = "before",
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label: string;
  fontSize: number;
  tone: "muted" | "brand";
  textSide?: "before" | "after";
}) {
  const horizontal = y1 === y2;
  const tick = fontSize * 0.45;
  const stroke = fontSize * 0.07;
  const color =
    tone === "brand"
      ? "stroke-brand fill-brand-ink"
      : "stroke-muted-foreground fill-muted-foreground";
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const gap = fontSize * 0.35;
  return (
    <g className={color} data-measure={label}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={stroke} />
      {horizontal ? (
        <>
          <line
            x1={x1}
            y1={y1 - tick}
            x2={x1}
            y2={y1 + tick}
            strokeWidth={stroke}
          />
          <line
            x1={x2}
            y1={y2 - tick}
            x2={x2}
            y2={y2 + tick}
            strokeWidth={stroke}
          />
          <text
            x={mx}
            y={y1 - gap}
            textAnchor="middle"
            fontSize={fontSize}
            fontWeight={600}
            stroke="none"
          >
            {label}
          </text>
        </>
      ) : (
        <>
          <line
            x1={x1 - tick}
            y1={y1}
            x2={x1 + tick}
            y2={y1}
            strokeWidth={stroke}
          />
          <line
            x1={x2 - tick}
            y1={y2}
            x2={x2 + tick}
            y2={y2}
            strokeWidth={stroke}
          />
          <text
            x={0}
            y={0}
            textAnchor="middle"
            fontSize={fontSize}
            fontWeight={600}
            stroke="none"
            transform={`translate(${
              textSide === "before" ? x1 - gap : x1 + gap + fontSize * 0.7
            } ${my}) rotate(-90)`}
          >
            {label}
          </text>
        </>
      )}
    </g>
  );
}

const inches = (v: number) => `${prettyInches(v)}″`;

/**
 * The whole letter sheet with the design in every position, as one SVG: the
 * design is a single <symbol> placed with <use>, so it is decoded once
 * whether the sheet holds 1 label or 80.
 */
export function SheetArt({
  asset,
  format,
  fit,
  className,
  style,
  testId = "laser-sheet",
  measures = false,
}: {
  asset: DesignAsset | null;
  format: LaserFormat;
  fit: FitMode;
  className?: string;
  style?: CSSProperties;
  /** null for decorative copies (the format cards). */
  testId?: string | null;
  /** The sheet's and one label's width and height around the sheet. */
  measures?: boolean;
}) {
  const pad = measures ? SHEET_PAD : { top: 0, right: 0, bottom: 0, left: 0 };
  const viewW = LETTER_IN.width + pad.left + pad.right;
  const viewH = LETTER_IN.height + pad.top + pad.bottom;
  const rects = labelRects(format);
  const first = rects[0];
  // SVG ids end up in url(#…); keep them to safe characters.
  const id = `sheet${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const w = format.labelWidthIn;
  const h = format.labelHeightIn;
  const r = format.cornerRadiusIn;
  const image = asset?.kind === "image" ? asset : null;
  const unpreviewable = asset?.kind === "placeholder" ? asset.format : null;
  // How big the image is drawn in one label, in device pixels, so the sheet
  // gets a copy shrunk to about that size (sharp text, no moiré).
  const [ref, sheetPx] = useWidth<SVGSVGElement>();
  const pxPerIn = (sheetPx / viewW) * useDevicePixelRatio();
  const art = useSharpSrc(
    image?.src ?? null,
    neededImagePx(image, w, h, pxPerIn, fit),
  );
  return (
    <svg
      ref={ref}
      viewBox={`${-pad.left} ${-pad.top} ${viewW} ${viewH}`}
      className={cn(
        "text-paper-foreground mx-auto block w-full max-w-sm",
        // With measures the sheet is a rect inside, leaving room around it.
        !measures && "bg-paper border-paper-foreground/15 border shadow-sm",
        className,
      )}
      style={{ aspectRatio: `${viewW} / ${viewH}`, ...style }}
      data-testid={testId ?? undefined}
      data-labels={format.perSheet}
      // Labels pushed past the edge (admin layout preview) stay visible.
      overflow="visible"
      aria-hidden
    >
      <defs>
        <clipPath id={`${id}-clip`}>
          <rect width={w} height={h} rx={r} />
        </clipPath>
        {art ? (
          <symbol id={`${id}-art`} viewBox={`0 0 ${w} ${h}`}>
            <g clipPath={`url(#${id}-clip)`}>
              <image
                href={art}
                width={w}
                height={h}
                preserveAspectRatio={
                  fit === "cover" ? "xMidYMid slice" : "xMidYMid meet"
                }
              />
            </g>
          </symbol>
        ) : null}
      </defs>
      {measures ? (
        <rect
          width={LETTER_IN.width}
          height={LETTER_IN.height}
          className="fill-paper"
          stroke="currentColor"
          strokeOpacity={0.15}
          strokeWidth={0.02}
        />
      ) : null}
      {rects.map((p, i) => (
        <g key={i} transform={`translate(${p.x} ${p.y})`}>
          <rect
            width={w}
            height={h}
            rx={r}
            className={
              art
                ? "fill-paper"
                : unpreviewable
                  ? "fill-brand/20"
                  : "fill-brand/10"
            }
            stroke="currentColor"
            strokeOpacity={0.15}
            strokeWidth={0.012}
          />
          {art ? <use href={`#${id}-art`} width={w} height={h} /> : null}
        </g>
      ))}
      {measures ? (
        <g data-testid="measures">
          <Dimension
            x1={0}
            y1={-0.85}
            x2={LETTER_IN.width}
            y2={-0.85}
            label={inches(LETTER_IN.width)}
            fontSize={DIM_FONT}
            tone="muted"
          />
          <Dimension
            x1={LETTER_IN.width + 0.35}
            y1={0}
            x2={LETTER_IN.width + 0.35}
            y2={LETTER_IN.height}
            label={inches(LETTER_IN.height)}
            fontSize={DIM_FONT}
            tone="muted"
            textSide="after"
          />
          {format.perSheet > 1 && first ? (
            <>
              {/* A side the label shares with the sheet is measured once. */}
              <rect
                x={first.x}
                y={first.y}
                width={w}
                height={h}
                rx={r}
                fill="none"
                className="stroke-brand"
                strokeWidth={0.04}
              />
              {w !== LETTER_IN.width ? (
                <Dimension
                  x1={first.x}
                  y1={-0.3}
                  x2={first.x + w}
                  y2={-0.3}
                  label={inches(w)}
                  fontSize={DIM_FONT}
                  tone="brand"
                />
              ) : null}
              {h !== LETTER_IN.height ? (
                <Dimension
                  x1={-0.3}
                  y1={first.y}
                  x2={-0.3}
                  y2={first.y + h}
                  label={inches(h)}
                  fontSize={DIM_FONT}
                  tone="brand"
                />
              ) : null}
            </>
          ) : null}
        </g>
      ) : null}
      {unpreviewable ? (
        // A file we can't draw (CDR, some AI): say it arrived.
        <g data-testid="sheet-file-badge">
          <rect
            x={LETTER_IN.width / 2 - 2.4}
            y={LETTER_IN.height / 2 - 0.55}
            width={4.8}
            height={1.1}
            rx={0.2}
            className="fill-paper"
            stroke="currentColor"
            strokeOpacity={0.2}
            strokeWidth={0.02}
          />
          <text
            x={LETTER_IN.width / 2}
            y={LETTER_IN.height / 2 + 0.14}
            textAnchor="middle"
            fontSize={0.42}
            fontWeight={600}
            className="fill-current"
          >
            {`${unpreviewable.toUpperCase()} · sin vista previa`}
          </text>
        </g>
      ) : null}
    </svg>
  );
}

/** The sheet as large as it can be inside its box (definite width and height). */
export function FittedSheet(props: {
  asset: DesignAsset | null;
  format: LaserFormat;
  fit: FitMode;
  className?: string;
  measures?: boolean;
}) {
  const { className, ...rest } = props;
  const pad = props.measures
    ? SHEET_PAD
    : { top: 0, right: 0, bottom: 0, left: 0 };
  const ratio =
    (LETTER_IN.width + pad.left + pad.right) /
    (LETTER_IN.height + pad.top + pad.bottom);
  return (
    <div
      className={cn("flex items-center justify-center", className)}
      style={{ containerType: "size" }}
    >
      <SheetArt
        {...rest}
        className="max-w-none"
        style={{ width: `min(100cqw, ${ratio} * 100cqh)` }}
      />
    </div>
  );
}

/**
 * One label, enlarged, with its width on top and its height on the right
 * (the "Una etiqueta" view with "Medidas" on). Fills its box (definite width
 * and height) keeping the proportion.
 */
export function MeasuredLabel({
  asset,
  format,
  fit,
  className,
}: {
  asset: DesignAsset | null;
  format: LaserFormat;
  fit: FitMode;
  className?: string;
}) {
  const id = `label${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const w = format.labelWidthIn;
  const h = format.labelHeightIn;
  const r = format.cornerRadiusIn;
  // Everything scales with the label, so the measures read the same size
  // on a 1¾ × ½″ label and on a full sheet.
  const font = Math.max(w, h) * 0.06;
  const pad = { top: font * 2.6, right: font * 2.6, bottom: font, left: font };
  const viewW = w + pad.left + pad.right;
  const viewH = h + pad.top + pad.bottom;
  const image = asset?.kind === "image" ? asset : null;
  const [ref, svgPx] = useWidth<SVGSVGElement>();
  const pxPerIn = (svgPx / viewW) * useDevicePixelRatio();
  const art = useSharpSrc(
    image?.src ?? null,
    neededImagePx(image, w, h, pxPerIn, fit),
  );
  // No picture to draw: say what goes here, like the plain label view.
  const placeholder = art
    ? null
    : asset
      ? asset.format.toUpperCase()
      : "Tu diseño";
  return (
    <div
      className={cn("flex items-center justify-center", className)}
      style={{ containerType: "size" }}
    >
      <svg
        ref={ref}
        viewBox={`${-pad.left} ${-pad.top} ${viewW} ${viewH}`}
        className="text-paper-foreground block"
        style={{
          width: `min(100cqw, ${viewW / viewH} * 100cqh)`,
          aspectRatio: `${viewW} / ${viewH}`,
        }}
        data-testid="measured-label"
        aria-hidden
      >
        <defs>
          <clipPath id={`${id}-clip`}>
            <rect width={w} height={h} rx={r} />
          </clipPath>
        </defs>
        <rect
          width={w}
          height={h}
          rx={r}
          className={art ? "fill-paper" : "fill-brand/10"}
          stroke="currentColor"
          strokeOpacity={0.2}
          strokeWidth={font * 0.08}
        />
        {art ? (
          <g clipPath={`url(#${id}-clip)`}>
            <image
              href={art}
              width={w}
              height={h}
              preserveAspectRatio={
                fit === "cover" ? "xMidYMid slice" : "xMidYMid meet"
              }
            />
          </g>
        ) : null}
        {placeholder ? (
          <g data-testid="label-placeholder">
            <rect
              x={Math.min(w, h) * 0.08}
              y={Math.min(w, h) * 0.08}
              width={w - Math.min(w, h) * 0.16}
              height={h - Math.min(w, h) * 0.16}
              rx={Math.min(w, h) * 0.06}
              fill="none"
              className="stroke-brand/50"
              strokeWidth={font * 0.08}
              strokeDasharray={`${font * 0.4} ${font * 0.3}`}
            />
            <text
              x={w / 2}
              y={h / 2}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={Math.min(w, h) * 0.22}
              fontWeight={600}
              className="fill-current"
              fillOpacity={0.6}
            >
              {placeholder}
            </text>
          </g>
        ) : null}
        <g data-testid="measures">
          <Dimension
            x1={0}
            y1={-font * 1.2}
            x2={w}
            y2={-font * 1.2}
            label={inches(w)}
            fontSize={font}
            tone="brand"
          />
          <Dimension
            x1={w + font * 1.2}
            y1={0}
            x2={w + font * 1.2}
            y2={h}
            label={inches(h)}
            fontSize={font}
            tone="brand"
            textSide="after"
          />
        </g>
      </svg>
    </div>
  );
}

/**
 * The empty label: a dashed artwork area with an icon, so it reads as "your
 * design goes here". Sizes follow the label (container units).
 */
function LabelPlaceholder({
  wide,
  text,
  file,
}: {
  wide: boolean;
  text: string;
  /** A file we can't draw (CDR, AI): file icon instead of "add image". */
  file: boolean;
}) {
  const Icon = file ? FileIcon : ImagePlusIcon;
  return (
    <div className="size-full p-[clamp(2px,5cqw,14px)]">
      <div
        className={cn(
          "border-brand/40 bg-brand/[0.06] flex size-full items-center justify-center gap-[clamp(2px,3cqw,10px)] rounded-[clamp(2px,3cqw,12px)] border border-dashed",
          wide ? "flex-row" : "flex-col",
        )}
      >
        <Icon
          aria-hidden
          strokeWidth={1.75}
          className={cn(
            "text-brand shrink-0",
            wide
              ? "size-[clamp(8px,9cqw,28px)]"
              : "size-[clamp(10px,16cqw,44px)]",
          )}
        />
        <span className="text-paper-foreground/60 truncate text-[clamp(8px,7cqw,16px)] leading-none font-medium tracking-tight @max-[4.5rem]:hidden">
          {text}
        </span>
      </div>
    </div>
  );
}
