"use client";

import { revokeDesignAsset } from "@/lib/design-file/downscale";
import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import type { LabelConfig } from "@/lib/configurator/types";
import type { DigitalSettings } from "@/lib/settings/schema";
import {
  cheaperSize,
  labelsLostToMarks,
} from "@/lib/configurator/planilla-tips";
import { quoteOrder } from "@/lib/configurator/pricing";
import {
  digitalPresetQuery,
  type DigitalPreset,
} from "@/lib/configurator/preset";
import {
  configuratorReducer,
  designSizeTarget,
  stateWithPreset,
} from "@/lib/configurator/state";
import { checkFile } from "@/lib/design-file/check-file";
import { loadDesign } from "@/lib/design-file/load-design";
import type { DesignAsset } from "@/lib/design-file/types";

const revoke = revokeDesignAsset;

export function useConfigurator(
  mxnPerUsd: number,
  digital: DigitalSettings,
  /** Options from a use page's link (?material=&acabado=&forma=). */
  preset?: DigitalPreset,
) {
  const [state, dispatch] = useReducer(
    configuratorReducer,
    preset,
    stateWithPreset,
  );
  // Another use page's link while the designer is open: its options apply
  // over the design in progress. A link without options (the header's)
  // changes nothing, so navigating never throws the work away.
  const presetKey = preset ? digitalPresetQuery(preset) : "";
  const [appliedPreset, setAppliedPreset] = useState(presetKey);
  if (presetKey !== appliedPreset) {
    setAppliedPreset(presetKey);
    if (preset && presetKey) dispatch({ type: "applyPreset", preset });
  }
  const [file, setFile] = useState<File | null>(null);
  const assetRef = useRef<DesignAsset | null>(null);

  useEffect(() => {
    const previous = assetRef.current;
    assetRef.current = state.asset;
    if (previous && previous !== state.asset) revoke(previous);
  }, [state.asset]);

  const latestUpload = useRef(0);

  useEffect(
    () => () => {
      latestUpload.current++;
      revoke(assetRef.current);
    },
    [],
  );

  const uploadFile = useCallback(async (file: File) => {
    const check = checkFile(file.name, file.size);
    if (!check.ok) {
      // A rejection leaves any in-flight valid load alone.
      dispatch({ type: "fileRejected", error: check.error });
      return;
    }
    const id = ++latestUpload.current;
    dispatch({ type: "fileLoading" });
    // A new upload: PDFs are read as their TrimBox (pdf-box.ts).
    const asset = await loadDesign(file, check.format, "trim");
    if (id !== latestUpload.current) {
      revoke(asset);
      return;
    }
    dispatch({ type: "assetLoaded", asset });
    setFile(file);
  }, []);

  const restore = useCallback(
    (config: LabelConfig, restoredFile: File, asset: DesignAsset) => {
      latestUpload.current++; // cancel any in-flight load
      dispatch({ type: "restore", config, asset });
      setFile(restoredFile);
    },
    [],
  );

  const quote = useMemo(
    () => quoteOrder(state.config, mxnPerUsd, digital),
    [state.config, mxnPerUsd, digital],
  );

  // Tips about the size on the planilla (planilla-tips.ts), only once
  // there's a design (prices show then). `quote` already follows every
  // field that changes them, so it stands for the config here.
  const hasDesign = Boolean(state.asset && file);
  const design = designSizeTarget(state);
  const designW = design?.widthIn;
  const designH = design?.heightIn;
  const cheaper = useMemo(
    () =>
      hasDesign
        ? cheaperSize(
            state.config,
            quote,
            mxnPerUsd,
            digital,
            designW !== undefined && designH !== undefined
              ? { widthIn: designW, heightIn: designH }
              : null,
          )
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- quote covers the config
    [hasDesign, quote, mxnPerUsd, digital, designW, designH],
  );
  const lostToMarks = useMemo(
    () => (hasDesign ? labelsLostToMarks(state.config, quote, digital) : 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- quote covers the config
    [hasDesign, quote, digital],
  );

  return {
    state,
    dispatch,
    uploadFile,
    quote,
    cheaper,
    lostToMarks,
    file,
    restore,
  };
}
