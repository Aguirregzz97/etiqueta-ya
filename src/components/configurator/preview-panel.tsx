"use client";

import { Button } from "@/components/ui/button";
import { BACKDROPS } from "@/lib/configurator/options";
import type {
  ConfiguratorAction,
  ConfiguratorState,
} from "@/lib/configurator/state";
import { cn } from "@/lib/utils";
import { PreviewStage } from "./preview-stage";

interface PreviewPanelProps {
  state: ConfiguratorState;
  dispatch: React.Dispatch<ConfiguratorAction>;
  className?: string;
}

export function PreviewPanel({
  state,
  dispatch,
  className,
}: PreviewPanelProps) {
  const { config } = state;

  return (
    <div
      className={cn(
        "bg-muted/30 relative overflow-hidden rounded-xl border",
        className,
      )}
    >
      <PreviewStage
        config={config}
        asset={state.asset}
        showGuides={state.showGuides}
      />
      <div className="absolute top-3 right-3 flex gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-pressed={state.showGuides}
          onClick={() => dispatch({ type: "toggleGuides" })}
        >
          Guías
        </Button>
      </div>
      {config.material === "bopp-clear" ? (
        <div className="bg-background/90 absolute bottom-3 left-3 flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs">
          <span>Fondo:</span>
          {BACKDROPS.map((b) => (
            <button
              key={b.id}
              type="button"
              aria-label={`Fondo ${b.label}`}
              aria-pressed={config.backdrop === b.id}
              onClick={() => dispatch({ type: "setBackdrop", backdrop: b.id })}
              className={cn(
                "size-5 rounded-full border-2",
                config.backdrop === b.id
                  ? "border-foreground"
                  : "border-transparent",
              )}
              style={{ backgroundColor: b.color }}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
