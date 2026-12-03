"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const MAX_REFRESHES = 20;

/** Re-renders the page every 3 s (up to a minute) until the webhook lands, then hints to reload. */
export function RefreshWhilePending({ pending }: { pending: boolean }) {
  const router = useRouter();
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => {
    if (!pending) return;
    let tries = 0;
    const timer = setInterval(() => {
      tries += 1;
      if (tries > MAX_REFRESHES) {
        clearInterval(timer);
        setGaveUp(true);
      } else router.refresh();
    }, 3000);
    return () => clearInterval(timer);
  }, [pending, router]);
  if (!pending || !gaveUp) return null;
  return (
    <p className="text-muted-foreground text-sm">
      Si ya pagaste, tu pedido se confirmará en unos minutos. Recarga la página
      para ver el estado.
    </p>
  );
}
