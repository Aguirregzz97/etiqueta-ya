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
import { LETTER_IN, labelRects, type LaserFormat } from "@/lib/laser/formats";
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
}: {
  asset: DesignAsset | null;
  format: LaserFormat;
  fit: FitMode;
  className?: string;
  style?: CSSProperties;
  /** null for decorative copies (the format cards). */
  testId?: string | null;
}) {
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
  const pxPerIn = (sheetPx / LETTER_IN.width) * useDevicePixelRatio();
  let neededPx = 0;
  if (image && image.widthPx > 0 && image.heightPx > 0) {
    const sx = (w * pxPerIn) / image.widthPx;
    const sy = (h * pxPerIn) / image.heightPx;
    const scale = fit === "cover" ? Math.max(sx, sy) : Math.min(sx, sy);
    neededPx = Math.max(image.widthPx, image.heightPx) * scale;
  }
  const art = useSharpSrc(image?.src ?? null, neededPx);
  return (
    <svg
      ref={ref}
      viewBox={`0 0 ${LETTER_IN.width} ${LETTER_IN.height}`}
      className={cn(
        "bg-paper border-paper-foreground/15 text-paper-foreground mx-auto block w-full max-w-sm border shadow-sm",
        className,
      )}
      style={{
        aspectRatio: `${LETTER_IN.width} / ${LETTER_IN.height}`,
        ...style,
      }}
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
      {labelRects(format).map((p, i) => (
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
}) {
  const { className, ...rest } = props;
  return (
    <div
      className={cn("flex items-center justify-center", className)}
      style={{ containerType: "size" }}
    >
      <SheetArt
        {...rest}
        className="max-w-none"
        style={{
          width: `min(100cqw, ${LETTER_IN.width / LETTER_IN.height} * 100cqh)`,
        }}
      />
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
