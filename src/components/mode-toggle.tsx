"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useState, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";

// One click flips light ↔ dark. The site starts on "system" (see layout.tsx);
// choosing the mode the OS already uses goes back to "system", so the site
// follows the OS again instead of pinning that choice.
//
// The icons swap with CSS keyframes (.theme-icon-* in globals.css), not
// transitions: next-themes' disableTransitionOnChange turns transitions off
// during the switch. `data-animate` is set on the first click so nothing
// animates on page load.
export function ModeToggle() {
  const { resolvedTheme, systemTheme, setTheme } = useTheme();
  const [animate, setAnimate] = useState(false);
  // The server can't know the visitor's theme, so aria-pressed is only set
  // after hydration (avoids a mismatch).
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

  function toggle() {
    const next = resolvedTheme === "dark" ? "light" : "dark";
    setTheme(next === systemTheme ? "system" : next);
    setAnimate(true);
  }

  return (
    <Button
      variant="outline"
      size="icon"
      onClick={toggle}
      data-animate={animate || undefined}
      aria-label="Modo oscuro"
      aria-pressed={hydrated ? resolvedTheme === "dark" : undefined}
      className="relative"
    >
      <Sun className="theme-icon-sun" aria-hidden />
      <Moon className="theme-icon-moon absolute" aria-hidden />
    </Button>
  );
}

function noopSubscribe() {
  return () => {};
}
