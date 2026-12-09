"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const DURATION_MS = 400;
// The site's ease-out curve, cubic-bezier(0.22, 1, 0.36, 1), approximated.
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  maximumFractionDigits: 0,
});
const int = new Intl.NumberFormat("es-MX");

export type CountFormat = "mxn" | "int";

function subscribeMotion(onChange: () => void) {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** True when the visitor asked for less motion. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}

/**
 * A number that counts up to `value` (from 0 the first time, then from what
 * it showed) in 400 ms. Shows the value at once under reduced motion.
 */
export function CountUp({
  value,
  format,
}: {
  value: number;
  format: CountFormat;
}) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (reduced) {
      from.current = value;
      setShown(value);
      return;
    }
    const start = from.current;
    const began = performance.now();
    let frame = requestAnimationFrame(function tick(t) {
      const p = Math.min(1, (t - began) / DURATION_MS);
      const v = start + (value - start) * easeOut(p);
      from.current = v;
      setShown(v);
      if (p < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [value, reduced]);
  const text =
    format === "mxn" ? mxn.format(shown) : int.format(Math.round(shown));
  return <span className="tabular-nums">{text}</span>;
}
