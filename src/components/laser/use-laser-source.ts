"use client";

import { revokeDesignAsset } from "@/lib/design-file/downscale";
import { useEffect, useRef, useState } from "react";
import { useCart } from "@/components/cart/cart-provider";
import type { EditSource } from "@/components/configurator/use-edit-line";
import { KINDS } from "@/lib/cart/kinds";
import type { LaserLabelConfig } from "@/lib/cart/kinds/laser-label";
import type { DesignAsset } from "@/lib/design-file/types";
import { fetchDesignAsset } from "@/lib/design-files/fetch-design";
import { getReorderLine } from "@/lib/orders/reorder-actions";

export type LaserSource = {
  /** The cart line being edited; null when ordering a past line again. */
  lineId: string | null;
  orderId: string | null;
  /** "EY-1042" when ordering a past line again. */
  orderLabel: string | null;
  config: LaserLabelConfig;
  file: File;
  asset: DesignAsset;
};

export type LaserSourceState =
  | { status: "off" }
  | { status: "loading" }
  | { status: "missing" }
  | ({ status: "ready" } & LaserSource);

/**
 * Loads a laser cart line, or a past order's laser line, and its original
 * file, once; `onReady` hands it to the designer (which then owns the asset).
 */
export function useLaserSource(
  source: EditSource | undefined,
  onReady: (loaded: LaserSource) => void,
): LaserSourceState {
  const { items, status } = useCart();
  const [state, setState] = useState<LaserSourceState>(
    source ? { status: "loading" } : { status: "off" },
  );
  const started = useRef(false);
  const onReadyRef = useRef(onReady);
  useEffect(() => {
    onReadyRef.current = onReady;
  });

  useEffect(() => {
    if (!source || status !== "ready" || started.current) return;
    started.current = true;
    let cancelled = false;
    let finished = false;
    const controller = new AbortController();
    void (async () => {
      try {
        let raw: unknown = null;
        let orderLabel: string | null = null;
        if (source.from === "cart") {
          const item = items.find((i) => i.id === source.lineId);
          raw = item?.kind === "laser-label" ? item.config : null;
        } else {
          const line = await getReorderLine(source.orderId, source.position);
          if (line.ok && line.kind === "laser-label") {
            raw = line.config;
            orderLabel = line.orderLabel;
          }
        }
        if (cancelled) return;
        // newSchema: only current formats and stored design files.
        const parsed = KINDS["laser-label"].newSchema!.safeParse(raw);
        if (!parsed.success) {
          finished = true;
          setState({ status: "missing" });
          return;
        }
        const config = parsed.data as LaserLabelConfig;
        const { file, asset } = await fetchDesignAsset(
          config.design,
          controller.signal,
        );
        if (cancelled) {
          // Unmounted while loading: release the preview, touch nothing.
          revokeDesignAsset(asset);
          return;
        }
        finished = true;
        const loaded: LaserSource = {
          lineId: source.from === "cart" ? source.lineId : null,
          orderId: source.from === "order" ? source.orderId : null,
          orderLabel,
          config,
          file,
          asset,
        };
        onReadyRef.current(loaded);
        setState({ status: "ready", ...loaded });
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
  }, [source, status, items]);

  return state;
}
