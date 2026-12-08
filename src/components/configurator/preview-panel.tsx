"use client";

import dynamic from "next/dynamic";
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type {
  ConfiguratorAction,
  ConfiguratorState,
} from "@/lib/configurator/state";
import {
  DEFAULT_CONTAINER,
  type Container,
} from "@/lib/configurator/containers";
import type { SheetLayout } from "@/lib/configurator/sheet-layout";
import { cn } from "@/lib/utils";
import { PreviewStage } from "./preview-stage";
import { SheetPreview } from "./sheet-preview";
import { Zoomable, designKey } from "./zoomable";
import { isWebGLAvailable } from "./webgl";

const Preview3D = dynamic(() => import("./preview-3d"), {
  ssr: false,
  loading: () => (
    <p className="text-muted-foreground p-8 text-center text-sm">
      Cargando vista 3D…
    </p>
  ),
});

const noopSubscribe = () => () => {};

interface PreviewPanelProps {
  state: ConfiguratorState;
  dispatch: React.Dispatch<ConfiguratorAction>;
  layout: SheetLayout;
  className?: string;
}

export function PreviewPanel({
  state,
  dispatch,
  layout,
  className,
}: PreviewPanelProps) {
  const { config } = state;
  const [open3d, setOpen3d] = useState(false);
  // Kept here so the chosen container survives closing the 3D dialog.
  const [container, setContainer] = useState<Container>(DEFAULT_CONTAINER);
  const [mode, setMode] = useState<"label" | "sheet">("label");
  const webgl = useSyncExternalStore(
    noopSubscribe,
    isWebGLAvailable,
    () => false,
  );

  return (
    <div
      className={cn(
        "bg-muted/30 relative overflow-hidden rounded-2xl border bg-[radial-gradient(var(--border)_1px,transparent_1px)] [background-size:18px_18px]",
        className,
      )}
    >
      {mode === "label" ? (
        <PreviewStage
          config={config}
          asset={state.asset}
          showGuides={state.showGuides}
        />
      ) : (
        <Zoomable
          // A new design or layout starts again at 100 %.
          resetKey={`${designKey(state.asset)}|${config.shape}|${config.widthIn}|${config.heightIn}`}
        >
          {(zoom) => (
            <SheetPreview
              config={config}
              asset={state.asset}
              layout={layout}
              showGuides={state.showGuides}
              zoom={zoom}
            />
          )}
        </Zoomable>
      )}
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
            variant={mode === m ? "default" : "ghost"}
            className="rounded-full px-3"
            aria-pressed={mode === m}
            onClick={() => setMode(m)}
          >
            {m === "label" ? "Etiqueta" : "Planilla"}
          </Button>
        ))}
      </div>
      {mode === "sheet" && layout.perSheet > 0 ? (
        <p
          className="bg-background/80 absolute bottom-3 left-3 rounded-full border px-3 py-1.5 text-xs tabular-nums shadow-sm backdrop-blur"
          data-testid="sheet-badge"
        >
          {layout.perSheet} por planilla · {Math.round(layout.usage * 100)}%
          aprovechado
        </p>
      ) : null}
      <div className="absolute top-3 right-3 flex gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="bg-background/80 rounded-full shadow-sm backdrop-blur"
          aria-pressed={state.showGuides}
          onClick={() => dispatch({ type: "toggleGuides" })}
        >
          Guías
        </Button>
        {webgl ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="bg-background/80 rounded-full shadow-sm backdrop-blur"
            onClick={() => setOpen3d(true)}
          >
            Ver en 3D
          </Button>
        ) : null}
      </div>
      <Dialog open={open3d} onOpenChange={setOpen3d}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Vista 3D</DialogTitle>
            <DialogDescription>
              Arrastra para girar. Usa la rueda o pellizca para acercar.
            </DialogDescription>
          </DialogHeader>
          {open3d ? (
            <Preview3D
              config={config}
              asset={state.asset}
              container={container}
              onContainerChange={setContainer}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
