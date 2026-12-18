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
import { quoteOrder } from "@/lib/configurator/pricing";
import { configuratorReducer, initialState } from "@/lib/configurator/state";
import { checkFile } from "@/lib/design-file/check-file";
import { loadDesign } from "@/lib/design-file/load-design";
import type { DesignAsset } from "@/lib/design-file/types";

const revoke = revokeDesignAsset;

export function useConfigurator(mxnPerUsd: number, digital: DigitalSettings) {
  const [state, dispatch] = useReducer(configuratorReducer, initialState);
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

  return { state, dispatch, uploadFile, quote, file, restore };
}
