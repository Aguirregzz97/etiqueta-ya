"use client";

import { CheckIcon } from "lucide-react";
import Link from "next/link";

export type AddFeedbackState =
  { kind: "idle" } | { kind: "added" } | { kind: "error"; message: string };

/** The line under an "Agregar al carrito" button. Always mounted so screen readers announce changes. */
export function AddFeedback({ state }: { state: AddFeedbackState }) {
  return (
    <p role="status" className="min-h-5 text-sm">
      {state.kind === "added" ? (
        <span className="flex items-center gap-1.5">
          <CheckIcon aria-hidden className="text-brand size-4" />
          Agregado al carrito.{" "}
          <Link
            href="/carrito"
            className="font-medium underline underline-offset-4"
          >
            Ver carrito
          </Link>
        </span>
      ) : state.kind === "error" ? (
        <span className="text-destructive">{state.message}</span>
      ) : null}
    </p>
  );
}
