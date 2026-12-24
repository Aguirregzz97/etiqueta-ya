import type { FileError } from "@/lib/design-file/check-file";
import type { DesignAsset } from "@/lib/design-file/types";
import { DEFAULT_CONFIG } from "./options";
import type { DigitalPreset } from "./preset";
import type {
  LabelConfig,
  LaminateId,
  MaterialId,
  ShapeId,
  Unit,
} from "./types";
import { applyShapeRule, clampSizeIn, fitAspectIn } from "./units";

export interface ConfiguratorState {
  config: LabelConfig;
  asset: DesignAsset | null;
  fileError: FileError | null;
  loadingFile: boolean;
  showGuides: boolean;
  /** The size fitted to the artwork, for "Usar el tamaño de mi diseño". */
  designSizeIn: { widthIn: number; heightIn: number } | null;
}

export type ConfiguratorAction =
  | { type: "setMaterial"; material: MaterialId }
  | { type: "setLaminate"; laminate: LaminateId }
  | { type: "setShape"; shape: ShapeId }
  | { type: "setWidth"; widthIn: number }
  | { type: "setHeight"; heightIn: number }
  | { type: "setSize"; widthIn: number; heightIn: number }
  | { type: "setUnit"; unit: Unit }
  | { type: "setLabels"; labels: number }
  | { type: "toggleGuides" }
  | { type: "fileLoading" }
  | { type: "fileRejected"; error: FileError }
  | { type: "assetLoaded"; asset: DesignAsset }
  | { type: "restore"; config: LabelConfig; asset: DesignAsset }
  | { type: "resetToDesignSize" }
  /** A use page's link opened on top of a design in progress. */
  | { type: "applyPreset"; preset: DigitalPreset };

export const initialState: ConfiguratorState = {
  config: DEFAULT_CONFIG,
  asset: null,
  fileError: null,
  loadingFile: false,
  showGuides: true,
  designSizeIn: null,
};

/**
 * The configurator's first state with a use page's options
 * (`digitalPresetFrom`), applied as if picked, so a shape's size rules hold.
 */
export function stateWithPreset(
  preset: DigitalPreset | undefined,
): ConfiguratorState {
  if (!preset) return initialState;
  return withPreset(initialState, preset);
}

/** A preset's options on top of `start` (its design and the rest kept). */
function withPreset(
  start: ConfiguratorState,
  preset: DigitalPreset,
): ConfiguratorState {
  let state = start;
  if (preset.material)
    state = configuratorReducer(state, {
      type: "setMaterial",
      material: preset.material,
    });
  if (preset.laminate)
    state = configuratorReducer(state, {
      type: "setLaminate",
      laminate: preset.laminate,
    });
  if (preset.shape)
    state = configuratorReducer(state, {
      type: "setShape",
      shape: preset.shape,
    });
  return state;
}

function withSize(
  config: LabelConfig,
  widthIn: number,
  heightIn: number,
  changed: "width" | "height",
): LabelConfig {
  const shaped = applyShapeRule(widthIn, heightIn, config.shape, changed);
  const size = clampSizeIn(shaped.widthIn, shaped.heightIn);
  const final =
    config.shape === "circle"
      ? {
          widthIn: Math.min(size.widthIn, size.heightIn),
          heightIn: Math.min(size.widthIn, size.heightIn),
        }
      : { widthIn: size.widthIn, heightIn: size.heightIn };
  return { ...config, ...final };
}

/**
 * The size that fits the artwork: its own size (PDF) or its proportion at
 * `widthIn`, within the limits.
 */
export function designSizeFor(
  asset: DesignAsset,
  widthIn: number,
): { widthIn: number; heightIn: number } | null {
  if (asset.kind !== "image") return null;
  const wanted = asset.physicalSizeIn
    ? {
        widthIn: asset.physicalSizeIn.width,
        heightIn: asset.physicalSizeIn.height,
      }
    : { widthIn, heightIn: (widthIn * asset.heightPx) / asset.widthPx };
  // One scale factor keeps the art's proportions inside the limits.
  return fitAspectIn(wanted.widthIn, wanted.heightIn);
}

/** The label size "Usar el tamaño de mi diseño" would set; null without a design. */
export function designSizeTarget(
  state: ConfiguratorState,
): { widthIn: number; heightIn: number } | null {
  const d = state.designSizeIn;
  if (!d) return null;
  const c = withSize(state.config, d.widthIn, d.heightIn, "width");
  return { widthIn: c.widthIn, heightIn: c.heightIn };
}

export function configuratorReducer(
  state: ConfiguratorState,
  action: ConfiguratorAction,
): ConfiguratorState {
  const { config } = state;
  switch (action.type) {
    case "setMaterial":
      return { ...state, config: { ...config, material: action.material } };
    case "setLaminate":
      return { ...state, config: { ...config, laminate: action.laminate } };
    case "setShape": {
      const next = { ...config, shape: action.shape };
      return {
        ...state,
        config: withSize(next, next.widthIn, next.heightIn, "width"),
      };
    }
    case "setWidth":
      return {
        ...state,
        config: withSize(config, action.widthIn, config.heightIn, "width"),
      };
    case "setHeight":
      return {
        ...state,
        config: withSize(config, config.widthIn, action.heightIn, "height"),
      };
    case "setSize":
      return {
        ...state,
        config: withSize(config, action.widthIn, action.heightIn, "width"),
      };
    case "setUnit":
      return { ...state, config: { ...config, unit: action.unit } };
    case "setLabels": {
      if (!Number.isFinite(action.labels) || action.labels < 1) return state;
      return {
        ...state,
        config: { ...config, labels: Math.round(action.labels) },
      };
    }
    case "toggleGuides":
      return { ...state, showGuides: !state.showGuides };
    case "fileLoading":
      return { ...state, loadingFile: true, fileError: null };
    case "fileRejected":
      return { ...state, loadingFile: false, fileError: action.error };
    case "restore":
      // Reopening a cart line: keep its saved size (unlike assetLoaded,
      // which fits the size to the artwork).
      return {
        ...state,
        config: action.config,
        asset: action.asset,
        designSizeIn:
          action.asset.kind === "image" && action.asset.sizeUnknown
            ? null
            : designSizeFor(action.asset, action.config.widthIn),
        fileError: null,
        loadingFile: false,
      };
    case "applyPreset":
      return withPreset(state, action.preset);
    case "resetToDesignSize": {
      const d = state.designSizeIn;
      if (!d) return state;
      return {
        ...state,
        config: withSize(config, d.widthIn, d.heightIn, "width"),
      };
    }
    case "assetLoaded": {
      const { asset } = action;
      const fit = designSizeFor(asset, config.widthIn);
      const next = fit
        ? withSize(config, fit.widthIn, fit.heightIn, "width")
        : config;
      return {
        ...state,
        asset,
        config: next,
        // A file with no size of its own (some SVGs) has no size to go back to.
        designSizeIn: asset.kind === "image" && asset.sizeUnknown ? null : fit,
        fileError: null,
        loadingFile: false,
      };
    }
  }
}
