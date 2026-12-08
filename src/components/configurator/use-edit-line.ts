"use client";

import { revokeDesignAsset } from "@/lib/design-file/downscale";
import { useEffect, useRef, useState } from "react";
import { useCart } from "@/components/cart/cart-provider";
import {
  isDesignFileRef,
  type DigitalLabelConfig,
} from "@/lib/cart/kinds/digital-label";
import type { LabelConfig } from "@/lib/configurator/types";
import { getReorderLine } from "@/lib/orders/reorder-actions";
import type { DesignAsset } from "@/lib/design-file/types";
import { fetchDesignAsset } from "@/lib/design-files/fetch-design";

/** What the configurator reopens: a cart line, or a line of a past order. */
export type EditSource =
  | { from: "cart"; lineId: string }
  | { from: "order"; orderId: string; position: number };

export type EditState =
  | { status: "off" }
  | { status: "loading" }
  | { status: "missing" }
  | {
      status: "ready";
      /** The cart line being edited; null when ordering a past line again. */
      lineId: string | null;
      /** "EY-1042" when ordering a past line again. */
      orderLabel: string | null;
      designFileId: string;
      file: File;
    };

/**
 * Loads a cart line, or a past order's line, and its original file into the
 * configurator, once.
 */
export function useEditLine(
  source: EditSource | undefined,
  restore: (config: LabelConfig, file: File, asset: DesignAsset) => void,
): EditState {
  const { items, status } = useCart();
  const [state, setState] = useState<EditState>(
    source ? { status: "loading" } : { status: "off" },
  );
  const started = useRef(false);

  useEffect(() => {
    if (!source || status !== "ready" || started.current) return;
    started.current = true;
    let cancelled = false;
    let finished = false;
    const controller = new AbortController();
    void (async () => {
      try {
        let config: DigitalLabelConfig | null = null;
        let orderLabel: string | null = null;
        if (source.from === "cart") {
          const item = items.find((i) => i.id === source.lineId);
          config =
            item?.kind === "digital-label"
              ? (item.config as DigitalLabelConfig)
              : null;
        } else {
          const line = await getReorderLine(source.orderId, source.position);
          if (line.ok && line.kind === "digital-label") {
            config = line.config as DigitalLabelConfig;
            orderLabel = line.orderLabel;
          }
        }
        if (cancelled) return;
        if (!config || !isDesignFileRef(config.design)) {
          finished = true;
          setState({ status: "missing" });
          return;
        }
        const { design, ...labelConfig } = config;
        const { file, asset } = await fetchDesignAsset(
          design,
          controller.signal,
        );
        if (cancelled) {
          // Unmounted while loading: release the preview, touch nothing.
          revokeDesignAsset(asset);
          return;
        }
        finished = true;
        restore(labelConfig, file, asset);
        setState({
          status: "ready",
          lineId: source.from === "cart" ? source.lineId : null,
          orderLabel,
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
  }, [source, status, items, restore]);

  return state;
}
