"use client";

import { DownloadIcon, MoveIcon, RotateCcwIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { loadDesign } from "@/lib/design-file/load-design";
import { PDF_BOX_HEADER, asPdfBox } from "@/lib/design-file/pdf-box";
import type { DesignFormat } from "@/lib/design-file/types";
import type { FitMode } from "@/lib/laser/fit";
import type { LaserFormat } from "@/lib/laser/formats";
import { saveSheetAdjustment } from "@/lib/print/adjustment-actions";
import {
  MAX_ADJUST_NOTE,
  NO_ADJUST,
  adjustText,
  type SheetAdjust,
  type SheetAdjustVersion,
} from "@/lib/print/sheet-adjust";
import { SheetAdjustPanel } from "./sheet-adjust-panel";

const dateFormat = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Monterrey",
});

/**
 * A laser line's print sheet and its versions: Original, then each saved
 * correction (Ajuste 1, 2…), every one downloadable; the newest is the main
 * button. "Ajustar impresión" makes the next one.
 */
export function SheetVersions({
  orderId,
  position,
  path,
  versions,
  format,
  fit,
  design,
}: {
  orderId: string;
  position: number;
  /** The original sheet's download path (`?ajuste=N` for the others). */
  path: string;
  versions: SheetAdjustVersion[];
  /** The format with the line's layout. */
  format: LaserFormat;
  fit: FitMode;
  /** The customer's file, for the preview; null draws placeholders. */
  design: { id: string; fileName: string; format: DesignFormat } | null;
}) {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const newest = versions.at(-1) ?? null;
  const rows: {
    key: number;
    title: string;
    detail: string | null;
    href: string;
  }[] = [
    { key: 0, title: "Original", detail: null, href: path },
    ...versions.map((v) => ({
      key: v.version,
      title: `Ajuste ${v.version}`,
      detail: [
        adjustText(v),
        v.note,
        [v.createdByName, dateFormat.format(new Date(v.createdAt))]
          .filter(Boolean)
          .join(", "),
      ]
        .filter(Boolean)
        .join(" · "),
      href: `${path}?ajuste=${v.version}`,
    })),
  ];
  const latest = rows.at(-1)!;
  return (
    <div className="space-y-2.5" data-testid={`sheet-versions-${position}`}>
      <div className="flex flex-wrap gap-2">
        {/* The admin's one button pair: primary or the plain outline, small. */}
        <a
          href={latest.href}
          className={buttonVariants({ size: "sm" })}
          data-testid="sheet-download-latest"
        >
          <DownloadIcon aria-hidden />
          {newest ? `Hoja (PDF) · Ajuste ${newest.version}` : "Hoja (PDF)"}
        </a>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setNotice(null);
            setOpen(true);
          }}
          data-testid="sheet-adjust-open"
        >
          <MoveIcon aria-hidden />
          Ajustar impresión
        </Button>
      </div>
      {versions.length > 0 ? (
        <ol className="space-y-1 text-xs" aria-label="Versiones de la hoja">
          {rows.map((row, i) => (
            <li
              key={row.key}
              className="flex items-start gap-2"
              data-testid={`sheet-version-${row.key}`}
            >
              <span
                aria-hidden
                className="text-muted-foreground w-3 shrink-0 text-center"
              >
                {i === 0 ? "•" : "→"}
              </span>
              <span className="min-w-0 flex-1">
                <span className="font-medium">{row.title}</span>
                {row.detail ? (
                  <span className="text-muted-foreground"> · {row.detail}</span>
                ) : null}
              </span>
              <a
                href={row.href}
                className="text-brand-ink shrink-0 font-medium hover:underline"
                aria-label={`Descargar hoja de ${row.title}`}
              >
                Descargar hoja
              </a>
            </li>
          ))}
        </ol>
      ) : null}
      {notice ? (
        <p className="text-destructive text-xs" role="alert">
          {notice}
        </p>
      ) : null}
      {open ? (
        <AdjustDialog
          onClose={() => setOpen(false)}
          onDownloadFailed={setNotice}
          orderId={orderId}
          position={position}
          path={path}
          start={newest ?? NO_ADJUST}
          next={(newest?.version ?? 0) + 1}
          format={format}
          fit={fit}
          design={design}
        />
      ) : null}
    </div>
  );
}

const same = (a: SheetAdjust, b: SheetAdjust) =>
  a.offsetXMm === b.offsetXMm &&
  a.offsetYMm === b.offsetYMm &&
  a.bleedMm === b.bleedMm;

/** The design as an image for the preview (null while loading or unreadable). */
export function useDesignSrc(
  design: { id: string; fileName: string; format: DesignFormat } | null,
): { src: string | null; state: "loading" | "ready" | "none" } {
  const [result, setResult] = useState<{
    src: string | null;
    state: "loading" | "ready" | "none";
  }>({ src: null, state: design ? "loading" : "none" });
  useEffect(() => {
    if (!design) return;
    let live = true;
    let made: string | null = null;
    void (async () => {
      try {
        const res = await fetch(`/api/design-files/${design.id}`);
        if (!res.ok) throw new Error(`design ${res.status}`);
        const file = new File([await res.blob()], design.fileName);
        const asset = await loadDesign(
          file,
          design.format,
          asPdfBox(res.headers.get(PDF_BOX_HEADER)),
        );
        made = asset.kind === "image" ? asset.src : null;
        // Closed before it loaded: nobody will show it.
        if (!live) {
          if (made?.startsWith("blob:")) URL.revokeObjectURL(made);
          return;
        }
        if (live)
          setResult(
            made ? { src: made, state: "ready" } : { src: null, state: "none" },
          );
      } catch (error) {
        console.error("print: preview design failed:", error);
        if (live) setResult({ src: null, state: "none" });
      }
    })();
    return () => {
      live = false;
      if (made?.startsWith("blob:")) URL.revokeObjectURL(made);
    };
  }, [design]);
  return result;
}

function AdjustDialog({
  onClose,
  onDownloadFailed,
  orderId,
  position,
  path,
  start,
  next,
  format,
  fit,
  design,
}: {
  onClose: () => void;
  /** Saved, but its PDF didn't come: said under the list. */
  onDownloadFailed: (message: string) => void;
  orderId: string;
  position: number;
  path: string;
  /** The newest version's values (the original's when none). */
  start: SheetAdjust;
  next: number;
  format: LaserFormat;
  fit: FitMode;
  design: { id: string; fileName: string; format: DesignFormat } | null;
}) {
  const router = useRouter();
  const [adjust, setAdjust] = useState<SheetAdjust>({
    offsetXMm: start.offsetXMm,
    offsetYMm: start.offsetYMm,
    bleedMm: start.bleedMm,
  });
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startSaving] = useTransition();
  const preview = useDesignSrc(design);
  const unchanged = same(adjust, start);

  const save = () => {
    setError(null);
    startSaving(async () => {
      const result = await saveSheetAdjustment({
        orderId,
        position,
        adjust,
        note: note.trim() || undefined,
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      // The new version downloads right away; the list shows it after. It
      // is fetched first so an error stays here instead of replacing the page.
      router.refresh();
      const url = `${path}?ajuste=${result.version}`;
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`sheet ${res.status}`);
        const name =
          /filename\*=UTF-8''([^;]+)/.exec(
            res.headers.get("Content-Disposition") ?? "",
          )?.[1] ?? null;
        const href = URL.createObjectURL(await res.blob());
        const link = document.createElement("a");
        link.href = href;
        link.download = name
          ? decodeURIComponent(name)
          : `ajuste ${result.version}.pdf`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(href), 60_000);
      } catch (error) {
        console.error("print: adjusted sheet download failed:", error);
        onDownloadFailed(
          `Guardamos el Ajuste ${result.version}, pero no pudimos generar su PDF. Descárgalo de la lista en un momento.`,
        );
      }
      router.refresh();
      onClose();
    });
  };

  return (
    <Dialog open onOpenChange={(o) => (o ? null : onClose())}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Ajustar impresión</DialogTitle>
          <DialogDescription>
            Si la impresión no cae en las etiquetas, mueve el diseño o agrega
            sangrado. Se guarda como <strong>Ajuste {next}</strong>; las
            versiones anteriores siguen disponibles.
          </DialogDescription>
        </DialogHeader>
        <SheetAdjustPanel
          src={preview.src}
          status={
            preview.state === "loading"
              ? "Cargando diseño…"
              : preview.state === "none" && design
                ? "Este diseño no tiene vista previa; el PDF sí lo coloca."
                : null
          }
          format={format}
          fit={fit}
          adjust={adjust}
          onChange={setAdjust}
        >
          <label className="block space-y-1">
            <span className="text-xs font-medium">Nota (opcional)</span>
            <Input
              value={note}
              maxLength={MAX_ADJUST_NOTE}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ej. impresora de la oficina"
            />
          </label>
          <p className="text-sm">
            <span className="text-muted-foreground">Ajuste {next}: </span>
            <span className="font-medium" data-testid="adjust-summary">
              {adjustText(adjust)}
            </span>
          </p>
        </SheetAdjustPanel>
        {error ? (
          <p className="text-destructive text-sm" role="alert">
            {error}
          </p>
        ) : null}
        <DialogFooter className="sm:justify-between">
          <Button
            variant="ghost"
            onClick={() => setAdjust(NO_ADJUST)}
            disabled={pending || same(adjust, NO_ADJUST)}
          >
            <RotateCcwIcon data-icon="inline-start" />
            Como el original
          </Button>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button variant="outline" onClick={onClose} disabled={pending}>
              Cancelar
            </Button>
            <Button
              onClick={save}
              disabled={pending || unchanged}
              data-testid="adjust-save"
            >
              <DownloadIcon data-icon="inline-start" />
              {pending ? "Guardando…" : `Guardar ajuste ${next} y descargar`}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
