"use client";

import {
  CheckCircle2Icon,
  FileIcon,
  Loader2Icon,
  UploadIcon,
} from "lucide-react";
import { useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ACCEPT_ATTR,
  isLowResolution,
  minPixelsFor,
  type ArtFit,
  type FileError,
} from "@/lib/design-file/check-file";
import type { DesignAsset } from "@/lib/design-file/types";
import { cn } from "@/lib/utils";
import { FILE_ERROR_MESSAGES, PLACEHOLDER_TIPS } from "./messages";

interface FileDropProps {
  asset: DesignAsset | null;
  fileError: FileError | null;
  loading: boolean;
  widthIn: number;
  heightIn: number;
  marginIn: number;
  /** How the artwork sits in the label (digital: always "cover"). */
  fit?: ArtFit;
  onFile: (file: File) => void;
}

export function FileDrop({
  asset,
  fileError,
  loading,
  widthIn,
  heightIn,
  marginIn,
  fit = "cover",
  onFile,
}: FileDropProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const openPicker = () => inputRef.current?.click();
  const dropHandlers = {
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(true);
    },
    onDragLeave: () => setDragging(false),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      const file = e.dataTransfer.files[0];
      if (file) onFile(file);
    },
  };
  // Keep the card (and its focused button) while a replacement loads.
  const showFileCard = asset !== null;

  return (
    <div className="space-y-2">
      {showFileCard ? (
        <div
          {...dropHandlers}
          data-testid="file-card"
          className={cn(
            "bg-muted/30 flex items-center gap-4 rounded-xl border p-3 transition-colors",
            dragging && "border-brand bg-brand/5",
          )}
        >
          <div className="bg-background flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border">
            {asset.kind === "image" ? (
              // eslint-disable-next-line @next/next/no-img-element -- local object URL
              <img
                src={asset.src}
                alt=""
                className="size-full object-contain"
              />
            ) : (
              <FileIcon className="text-muted-foreground size-6" />
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="truncate text-sm font-medium">{asset.fileName}</p>
            <p
              className={cn(
                "flex items-center gap-1 text-xs",
                asset.kind === "image"
                  ? "text-brand-ink"
                  : "text-amber-700 dark:text-amber-400",
              )}
            >
              {loading ? (
                <span className="text-muted-foreground flex items-center gap-1">
                  <Loader2Icon className="size-3.5 animate-spin" aria-hidden />
                  Cargando tu nuevo archivo…
                </span>
              ) : asset.kind === "image" ? (
                <>
                  <CheckCircle2Icon className="size-3.5" aria-hidden />
                  Listo · vista previa en tu etiqueta
                </>
              ) : (
                "Recibido · sin vista previa"
              )}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0"
            onClick={openPicker}
          >
            Cambiar archivo
          </Button>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          onClick={openPicker}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              openPicker();
            }
          }}
          {...dropHandlers}
          className={cn(
            "hover:border-brand hover:bg-brand/5 focus-visible:ring-ring/50 bg-muted/30 flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed p-6 text-center transition-colors outline-none focus-visible:ring-3",
            dragging && "border-brand bg-brand/5",
          )}
        >
          <span className="bg-background inline-flex size-10 items-center justify-center rounded-full border">
            <UploadIcon className="text-brand size-5" />
          </span>
          <p className="text-sm">
            Arrastra tu diseño aquí o{" "}
            <span className="font-medium underline">elige un archivo</span>
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
            <Badge variant="secondary">Vista previa al instante</Badge>
            <span className="font-medium">PDF · PNG · SVG · JPG</span>
          </div>
          <p className="text-muted-foreground text-xs">
            También aceptamos AI y CDR (sin vista previa garantizada). Máximo 50
            MB.
          </p>
        </div>
      )}
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT_ATTR}
        tabIndex={-1}
        className="sr-only"
        data-testid="file-input"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          e.target.value = "";
        }}
      />
      <div aria-live="polite" className="space-y-1 text-xs">
        {loading && !asset ? (
          <p className="text-muted-foreground">Cargando tu archivo…</p>
        ) : null}
        {fileError ? (
          <p className="text-destructive">{FILE_ERROR_MESSAGES[fileError]}</p>
        ) : null}
        {asset?.kind === "placeholder" ? (
          <p className="text-amber-700 dark:text-amber-400">
            {PLACEHOLDER_TIPS[asset.reason]}
          </p>
        ) : null}
        {asset?.kind === "image" && (asset.pageCount ?? 1) > 1 ? (
          <p className="text-muted-foreground">
            Tu PDF tiene varias páginas; usamos la primera.
          </p>
        ) : null}
        {asset?.kind === "image" &&
        isLowResolution(asset, widthIn, heightIn, marginIn, fit) ? (
          <LowResolutionNote
            image={asset}
            widthIn={widthIn}
            heightIn={heightIn}
            marginIn={marginIn}
            fit={fit}
          />
        ) : null}
      </div>
    </div>
  );
}

/** Pixelation warning with the size that would print sharp enough. */
function LowResolutionNote({
  image,
  widthIn,
  heightIn,
  marginIn,
  fit,
}: {
  image: { widthPx: number; heightPx: number };
  widthIn: number;
  heightIn: number;
  marginIn: number;
  fit: ArtFit;
}) {
  // In the image's own proportion, so the numbers fit the file they have.
  const { widthPx, heightPx } = minPixelsFor(
    image,
    widthIn,
    heightIn,
    marginIn,
    fit,
  );
  const n = (v: number) => v.toLocaleString("es-MX");
  return (
    <p
      className="text-amber-700 dark:text-amber-400"
      data-testid="low-resolution"
    >
      Tu imagen puede verse pixelada a este tamaño. Usa una imagen de al menos{" "}
      <strong className="tabular-nums">
        {n(widthPx)} × {n(heightPx)} px
      </strong>{" "}
      o un PDF.
    </p>
  );
}
