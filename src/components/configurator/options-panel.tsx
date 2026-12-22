"use client";

import { useEffect, useRef, useState } from "react";
import {
  LAMINATES,
  MATERIALS,
  SHAPES,
  findChoice,
} from "@/lib/configurator/options";
import type { CheaperSize } from "@/lib/configurator/planilla-tips";
import type { Quote } from "@/lib/configurator/pricing";
import type {
  ConfiguratorAction,
  ConfiguratorState,
} from "@/lib/configurator/state";
import { designSizeTarget } from "@/lib/configurator/state";
import { formatLength } from "@/lib/configurator/units";
import { ChoiceGroup } from "./choice-group";
import { FileDrop } from "./file-drop";
import { QuantityInput } from "./quantity-input";
import { SizePicker } from "./size-picker";
import { StepCard, type StepStatus } from "./step-card";

interface OptionsPanelProps {
  state: ConfiguratorState;
  dispatch: React.Dispatch<ConfiguratorAction>;
  onFile: (file: File) => void;
  quote: Quote;
  /** A slightly smaller size that costs less (planilla-tips.ts); null: none. */
  cheaper: CheaperSize | null;
  /** Labels per planilla the registration-mark keep-out costs. */
  lostToMarks: number;
}

const STEPS = [1, 2, 3, 4] as const;
type Step = (typeof STEPS)[number];

/** Briefly glows a step card; skipped under reduced motion. */
function glow(el: HTMLElement): () => void {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return () => {};
  }
  // Web Animations sit above the card's CSS scroll-reveal animation, and
  // React re-renders can't strip them mid-glow the way a class could be.
  const brand =
    getComputedStyle(document.documentElement)
      .getPropertyValue("--brand")
      .trim() || "#13316d";
  const animation = el.animate(
    [
      { boxShadow: `0 0 0 0 color-mix(in oklch, ${brand} 45%, transparent)` },
      { boxShadow: "0 0 0 16px transparent" },
    ],
    { duration: 1200, iterations: 2, easing: "ease-out" },
  );
  return () => animation.cancel();
}

export function OptionsPanel({
  state,
  dispatch,
  onFile,
  quote,
  cheaper,
  lostToMarks,
}: OptionsPanelProps) {
  const { config } = state;
  // Steps 2-4 always hold valid defaults, so "done" means the customer used
  // the step, or used a later one (accepting the defaults above it).
  const [touched, setTouched] = useState<ReadonlySet<Step>>(() => new Set());
  const touch = (step: Step) =>
    setTouched((prev) => (prev.has(step) ? prev : new Set(prev).add(step)));
  const lastTouched = Math.max(0, ...touched);
  const isDone = (step: Step) =>
    step === 1 ? state.asset !== null : touched.has(step) || lastTouched > step;
  const active = STEPS.find((step) => !isDone(step));
  const status = (step: Step): StepStatus =>
    isDone(step) ? "done" : step === active ? "active" : "idle";
  // A step counts as used only when something changes: an option button is
  // pressed or a field's value is edited (not just focused or clicked into).
  const interactions = (step: Step) => ({
    onClickCapture: (e: React.MouseEvent) => {
      if (e.target instanceof Element && e.target.closest("button")) {
        touch(step);
      }
    },
    onChangeCapture: () => touch(step),
  });

  // After a new design loads, bring step 2 into view and glow it.
  const step2Ref = useRef<HTMLElement>(null);
  const lastAsset = useRef(state.asset);
  useEffect(() => {
    const previous = lastAsset.current;
    lastAsset.current = state.asset;
    const el = step2Ref.current;
    if (!state.asset || state.asset === previous || !el) return;
    const { top, bottom } = el.getBoundingClientRect();
    const headerBottom =
      document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
    if (top < headerBottom || bottom > window.innerHeight) {
      const reduce = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      el.scrollIntoView({
        behavior: reduce ? "auto" : "smooth",
        block: "start",
      });
    }
    return glow(el);
  }, [state.asset]);

  return (
    <div className="space-y-4">
      <StepCard step={1} title="Tu diseño" status={status(1)}>
        <FileDrop
          asset={state.asset}
          fileError={state.fileError}
          loading={state.loadingFile}
          widthIn={config.widthIn}
          heightIn={config.heightIn}
          warnWhiteFrame
          onFile={onFile}
        />
      </StepCard>
      <StepCard
        ref={step2Ref}
        step={2}
        title="Material y acabado"
        status={status(2)}
        summary={`${findChoice(MATERIALS, config.material).label} · ${findChoice(LAMINATES, config.laminate).label}`}
        {...interactions(2)}
      >
        <ChoiceGroup
          title="Material"
          options={MATERIALS}
          value={config.material}
          help={findChoice(MATERIALS, config.material).help}
          onChange={(material) => dispatch({ type: "setMaterial", material })}
        />
        <ChoiceGroup
          title="Laminado"
          options={LAMINATES}
          value={config.laminate}
          help={findChoice(LAMINATES, config.laminate).help}
          onChange={(laminate) => dispatch({ type: "setLaminate", laminate })}
        />
      </StepCard>
      <StepCard
        step={3}
        title="Forma y tamaño"
        status={status(3)}
        summary={`${findChoice(SHAPES, config.shape).label} · ${formatLength(config.widthIn, config.unit)} × ${formatLength(config.heightIn, config.unit)}`}
        {...interactions(3)}
      >
        <ChoiceGroup
          title="Forma"
          options={SHAPES}
          value={config.shape}
          help={findChoice(SHAPES, config.shape).help}
          onChange={(shape) => dispatch({ type: "setShape", shape })}
        />
        <SizePicker
          config={config}
          designSize={designSizeTarget(state)}
          dispatch={dispatch}
          cheaper={cheaper}
          perSheet={quote.perSheet}
        />
      </StepCard>
      <StepCard
        step={4}
        title="Cantidad"
        status={status(4)}
        summary={
          quote.fits
            ? `${quote.labelsDelivered.toLocaleString("es-MX")} etiquetas`
            : undefined
        }
        {...interactions(4)}
      >
        <QuantityInput
          key={`${config.labels}-${quote.perSheet}`}
          requested={config.labels}
          quote={quote}
          lostToMarks={lostToMarks}
          onChange={(labels) => dispatch({ type: "setLabels", labels })}
        />
      </StepCard>
    </div>
  );
}
