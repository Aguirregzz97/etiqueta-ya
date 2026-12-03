import type { FileError } from "@/lib/design-file/check-file";
import type { DesignAsset } from "@/lib/design-file/types";
import { DEFAULT_CONFIG } from "./options";
import { fitMargin } from "./margin";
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
}

export type ConfiguratorAction =
  | { type: "setMaterial"; material: MaterialId }
  | { type: "setLaminate"; laminate: LaminateId }
  | { type: "setShape"; shape: ShapeId }
  | { type: "setWidth"; widthIn: number }
  | { type: "setHeight"; heightIn: number }
  | { type: "setSize"; widthIn: number; heightIn: number }
  | { type: "setMargin"; marginIn: number }
  | { type: "setUnit"; unit: Unit }
  | { type: "setLabels"; labels: number }
  | { type: "toggleGuides" }
  | { type: "fileLoading" }
  | { type: "fileRejected"; error: FileError }
  | { type: "assetLoaded"; asset: DesignAsset }
  | { type: "restore"; config: LabelConfig; asset: DesignAsset };

export const initialState: ConfiguratorState = {
  config: DEFAULT_CONFIG,
  asset: null,
  fileError: null,
  loadingFile: false,
  showGuides: true,
};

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
  return {
    ...config,
    ...final,
    marginIn: fitMargin(config.marginIn, final.widthIn, final.heightIn),
  };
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
    case "setMargin":
      return {
        ...state,
        config: {
          ...config,
          marginIn: fitMargin(action.marginIn, config.widthIn, config.heightIn),
        },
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
        fileError: null,
        loadingFile: false,
      };
    case "assetLoaded": {
      const { asset } = action;
      let next = config;
      if (asset.kind === "image") {
        const wanted = asset.physicalSizeIn
          ? {
              widthIn: asset.physicalSizeIn.width,
              heightIn: asset.physicalSizeIn.height,
            }
          : {
              widthIn: config.widthIn,
              heightIn: (config.widthIn * asset.heightPx) / asset.widthPx,
            };
        // One scale factor keeps the art's proportions inside the limits.
        const fit = fitAspectIn(wanted.widthIn, wanted.heightIn);
        next = withSize(config, fit.widthIn, fit.heightIn, "width");
      }
      return {
        ...state,
        asset,
        config: next,
        fileError: null,
        loadingFile: false,
      };
    }
  }
}
