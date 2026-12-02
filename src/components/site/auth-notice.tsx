"use client";

import { XIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  readAuthNotice,
  withoutAuthNotice,
  type AuthNotice as Notice,
} from "@/lib/auth/notice";
import { startGoogleSignIn } from "./user-menu";

const MESSAGES: Record<Notice, string> = {
  error: "No pudimos iniciar sesión con Google. Intenta de nuevo.",
  required: "Inicia sesión para ver tu cuenta.",
};

/**
 * Shows the outcome of a sign-in redirect (?auth=error|required) once, then
 * removes the param from the address bar. Reads window.location in an effect
 * (not useSearchParams) so static pages stay static.
 */
export function AuthNotice() {
  const pathname = usePathname();
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    const found = readAuthNotice(window.location.search);
    if (!found) return;
    // Syncing with the URL, an external system, so setState here is intended.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNotice(found);
    const { pathname: path, search, hash } = window.location;
    window.history.replaceState(
      window.history.state,
      "",
      withoutAuthNotice(`${path}${search}${hash}`, found),
    );
  }, [pathname]);

  if (!notice) return null;
  return (
    <div
      role="status"
      className="bg-muted border-b px-4 py-2.5 text-sm"
      data-testid="auth-notice"
    >
      <div className="mx-auto flex max-w-7xl items-center gap-3 lg:px-4">
        <p className="flex-1">{MESSAGES[notice]}</p>
        <Button size="sm" onClick={() => void startGoogleSignIn()}>
          Iniciar sesión
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Cerrar aviso"
          onClick={() => setNotice(null)}
        >
          <XIcon />
        </Button>
      </div>
    </div>
  );
}
