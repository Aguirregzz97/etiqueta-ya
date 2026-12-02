"use client";

// Palette switcher, rendered by the root layout only under `pnpm dev` and on
// Vercel preview deploys (never production). Recolours the real site so the
// owner can compare candidate themes on actual pages. Delete together with
// theme-palettes.ts once a palette is chosen.

import { MoonIcon, PaletteIcon, SunIcon, XIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";
import { BASELINE_ID, PALETTES, paletteCss } from "./theme-palettes";

const STORAGE_KEY = "theme-lab-palette";
const DEFAULT_PALETTE = PALETTES[0].id;
const noopSubscribe = () => () => {};

function readStored(): string {
  try {
    const id = window.localStorage.getItem(STORAGE_KEY);
    return PALETTES.some((p) => p.id === id) ? (id as string) : DEFAULT_PALETTE;
  } catch {
    return DEFAULT_PALETTE;
  }
}

export function ThemeLab() {
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  const [open, setOpen] = useState(false);
  const [paletteId, setPaletteId] = useState(() =>
    typeof window === "undefined" ? DEFAULT_PALETTE : readStored(),
  );
  const { resolvedTheme, setTheme } = useTheme();

  // Sync the choice to <html data-palette> and remember it.
  useEffect(() => {
    if (navigator.webdriver) return; // keep e2e runs on the real theme
    const root = document.documentElement;
    if (paletteId === BASELINE_ID) delete root.dataset.palette;
    else root.dataset.palette = paletteId;
    try {
      window.localStorage.setItem(STORAGE_KEY, paletteId);
    } catch {
      // Storage unavailable: the choice just won't persist.
    }
  }, [paletteId]);

  // Hidden under browser automation so local e2e runs match CI.
  if (!mounted || navigator.webdriver) return null;

  const current = PALETTES.find((p) => p.id === paletteId) ?? PALETTES[0];

  return (
    <>
      <style>{paletteCss()}</style>
      <div className="fixed top-[calc(var(--header-h)+0.75rem)] right-4 z-50 flex flex-col items-end text-sm">
        {open ? (
          <div
            role="dialog"
            aria-label="Probar paletas"
            className="bg-popover text-popover-foreground w-80 space-y-3 rounded-2xl border p-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <p className="font-semibold">Probar paletas</p>
              <button
                type="button"
                aria-label="Cerrar"
                onClick={() => setOpen(false)}
                className="hover:bg-muted rounded-full p-1"
              >
                <XIcon className="size-4" />
              </button>
            </div>

            <ul className="space-y-1">
              {PALETTES.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    aria-pressed={p.id === paletteId}
                    onClick={() => setPaletteId(p.id)}
                    className={cn(
                      "hover:bg-muted flex w-full items-start gap-3 rounded-xl p-2 text-left transition-colors",
                      p.id === paletteId && "bg-muted ring-ring/40 ring-1",
                    )}
                  >
                    <span className="mt-0.5 flex shrink-0 -space-x-1.5">
                      {p.swatch.map((color) => (
                        <span
                          key={color}
                          className="border-background size-5 rounded-full border-2"
                          style={{ background: color }}
                        />
                      ))}
                    </span>
                    <span>
                      <span className="block font-medium">{p.name}</span>
                      <span className="text-muted-foreground block text-xs">
                        {p.description}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>

            <div className="bg-muted flex gap-1 rounded-full p-1">
              {(
                [
                  ["light", "Claro", SunIcon],
                  ["dark", "Oscuro", MoonIcon],
                ] as const
              ).map(([mode, label, Icon]) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={resolvedTheme === mode}
                  onClick={() => setTheme(mode)}
                  className={cn(
                    "flex flex-1 items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-medium transition-colors",
                    resolvedTheme === mode
                      ? "bg-background shadow-sm"
                      : "text-muted-foreground",
                  )}
                >
                  <Icon className="size-3.5" />
                  {label}
                </button>
              ))}
            </div>
            <p className="text-muted-foreground text-xs">
              Solo visible en desarrollo y vistas previas. Navega el sitio para
              comparar.
            </p>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="bg-popover text-popover-foreground flex items-center gap-2 rounded-full border py-2 pr-4 pl-3 font-medium shadow-lg"
          >
            <PaletteIcon className="text-brand size-4" />
            {current.name}
          </button>
        )}
      </div>
    </>
  );
}
