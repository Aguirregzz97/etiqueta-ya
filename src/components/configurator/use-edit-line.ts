"use client";

import { useEffect, useRef, useState } from "react";
import { useCart } from "@/components/cart/cart-provider";
import {
  isDesignFileRef,
  type DigitalLabelConfig,
} from "@/lib/cart/kinds/digital-label";
import type { LabelConfig } from "@/lib/configurator/types";
import { checkFile } from "@/lib/design-file/check-file";
import { loadDesign } from "@/lib/design-file/load-design";
import type { DesignAsset } from "@/lib/design-file/types";

export type EditState =
  | { status: "off" }
  | { status: "loading" }
  | { status: "missing" }
  | { status: "ready"; lineId: string; designFileId: string; file: File };

/** Loads a cart line (and its original file) into the configurator, once. */
export function useEditLine(
  editLineId: string | undefined,
  restore: (config: LabelConfig, file: File, asset: DesignAsset) => void,
): EditState {
  const { items, status } = useCart();
  const [state, setState] = useState<EditState>(
    editLineId ? { status: "loading" } : { status: "off" },
  );
  const started = useRef(false);

  useEffect(() => {
    if (!editLineId || status !== "ready" || started.current) return;
    started.current = true;
    let cancelled = false;
    let finished = false;
    const controller = new AbortController();
    void (async () => {
      try {
        const item = items.find((i) => i.id === editLineId);
        const config =
          item?.kind === "digital-label"
            ? (item.config as DigitalLabelConfig)
            : null;
        if (!config || !isDesignFileRef(config.design)) {
          finished = true;
          setState({ status: "missing" });
          return;
        }
        const { design, ...labelConfig } = config;
        const response = await fetch(
          `/api/design-files/${design.designFileId}`,
          { signal: controller.signal },
        );
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const file = new File([await response.blob()], design.fileName, {
          type: response.headers.get("Content-Type") ?? "",
        });
        const check = checkFile(file.name, file.size);
        if (!check.ok) throw new Error(check.error);
        const asset = await loadDesign(file, check.format);
        if (cancelled) {
          // Unmounted while loading: release the preview, touch nothing.
          if (asset.kind === "image") URL.revokeObjectURL(asset.src);
          return;
        }
        finished = true;
        restore(labelConfig, file, asset);
        setState({
          status: "ready",
          lineId: editLineId,
          designFileId: design.designFileId,
          file,
        });
      } catch {
        if (cancelled) return;
        finished = true;
        setState({ status: "missing" });
      }
    })();
    return () => {
      // Real unmount (or a changed input) mid-load: stop, and let the next
      // run (including StrictMode's second effect run) start the load again.
      if (finished) return;
      cancelled = true;
      controller.abort();
      started.current = false;
    };
  }, [editLineId, status, items, restore]);

  return state;
}
