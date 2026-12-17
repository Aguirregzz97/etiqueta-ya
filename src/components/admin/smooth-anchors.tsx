"use client";

import { useEffect } from "react";

/**
 * Admin pages: links to a section on the same page ("Ir a Envío", the
 * order summary's chips) scroll there smoothly, so the page shows where it
 * went; instantly under reduced motion. Only those clicks: a page-wide
 * `scroll-behavior: smooth` breaks the board's drag and drop (the browser's
 * scrolling during a drag goes smooth too).
 */
export function SmoothAnchors() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.("a[href^='#']");
      const id = link?.getAttribute("href")?.slice(1);
      const target = id
        ? document.getElementById(decodeURIComponent(id))
        : null;
      if (!target) return;
      e.preventDefault();
      const reduce = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      target.scrollIntoView({
        behavior: reduce ? "auto" : "smooth",
        block: "start",
      });
      history.replaceState(null, "", `#${id}`);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return null;
}
