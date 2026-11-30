import type { FileError } from "@/lib/design-file/check-file";
import type { DesignAsset } from "@/lib/design-file/types";
import { DEFAULT_CONFIG } from "./options";
import type {
  BackdropId,
  FinishId,
  LabelConfig,
  MaterialId,
  Quantity,
  ShapeId,
  Unit,
} from "./types";
import { applyShapeRule, clampSizeIn } from "./units";

export interface ConfiguratorState {
  config: LabelConfig;
  asset: DesignAsset | null;
  fileError: FileError | null;
  loadingFile: boolean;
  showGuides: boolean;
}

export type ConfiguratorAction =
  | { type: "setMaterial"; material: MaterialId }
  | { type: "setFinish"; finish: FinishId }
  | { type: "setShape"; shape: ShapeId }
  | { type: "setWidth"; widthIn: number }
  | { type: "setHeight"; heightIn: number }
  | { type: "setSize"; widthIn: number; heightIn: number }
  | { type: "setUnit"; unit: Unit }
  | { type: "setQuantity"; quantity: Quantity }
  | { type: "setBackdrop"; backdrop: BackdropId }
  | { type: "toggleGuides" }
  | { type: "fileLoading" }
  | { type: "fileRejected"; error: FileError }
  | { type: "assetLoaded"; asset: DesignAsset };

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
  const size = applyShapeRule(
    clampSizeIn(widthIn).value,
    clampSizeIn(heightIn).value,
    config.shape,
    changed,
  );
  return { ...config, ...size };
}

export function configuratorReducer(
  state: ConfiguratorState,
  action: ConfiguratorAction,
): ConfiguratorState {
  const { config } = state;
  switch (action.type) {
    case "setMaterial":
      return { ...state, config: { ...config, material: action.material } };
    case "setFinish":
      return { ...state, config: { ...config, finish: action.finish } };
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
    case "setQuantity":
      return { ...state, config: { ...config, quantity: action.quantity } };
    case "setBackdrop":
      return { ...state, config: { ...config, backdrop: action.backdrop } };
    case "toggleGuides":
      return { ...state, showGuides: !state.showGuides };
    case "fileLoading":
      return { ...state, loadingFile: true, fileError: null };
    case "fileRejected":
      return { ...state, loadingFile: false, fileError: action.error };
    case "assetLoaded": {
      const { asset } = action;
      let next = config;
      if (asset.kind === "image") {
        next = asset.physicalSizeIn
          ? withSize(
              config,
              asset.physicalSizeIn.width,
              asset.physicalSizeIn.height,
              "width",
            )
          : withSize(
              config,
              config.widthIn,
              (config.widthIn * asset.heightPx) / asset.widthPx,
              "width",
            );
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
