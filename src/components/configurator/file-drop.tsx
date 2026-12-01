"use client";

import { UploadIcon } from "lucide-react";
import { useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import {
  ACCEPT_ATTR,
  isLowResolution,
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
  onFile: (file: File) => void;
}

export function FileDrop({
  asset,
  fileError,
  loading,
  widthIn,
  heightIn,
  marginIn,
  onFile,
}: FileDropProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  return (
    <div className="space-y-2">
      <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
        Tu diseño
      </p>
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files[0];
          if (file) onFile(file);
        }}
        className={cn(
          "hover:border-primary focus-visible:ring-ring/50 flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed p-5 text-center transition-colors outline-none focus-visible:ring-3",
          dragging && "border-primary bg-primary/5",
        )}
      >
        <UploadIcon className="text-muted-foreground size-6" />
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
        {loading ? (
          <p className="text-muted-foreground">Cargando tu archivo…</p>
        ) : null}
        {fileError ? (
          <p className="text-destructive">{FILE_ERROR_MESSAGES[fileError]}</p>
        ) : null}
        {asset && !loading ? (
          <p>
            Archivo: <span className="font-medium">{asset.fileName}</span>
          </p>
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
        {isLowResolution(asset, widthIn, heightIn, marginIn) ? (
          <p className="text-amber-700 dark:text-amber-400">
            Tu imagen puede verse pixelada a este tamaño. Usa una imagen más
            grande o un PDF.
          </p>
        ) : null}
      </div>
    </div>
  );
}
