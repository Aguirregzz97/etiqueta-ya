"use client";

import * as Sentry from "@sentry/nextjs";
import { Archivo } from "next/font/google";
import { useEffect } from "react";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

// Same type as the root layout, which this page replaces when it fails.
const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  axes: ["wdth"],
});

/** Last resort when the root layout itself fails: report it, offer a retry. */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html
      lang="es-MX"
      className={`${archivo.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="bg-background text-foreground flex min-h-full items-center justify-center p-6">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <main className="max-w-sm space-y-4 text-center">
            <h1 className="text-2xl font-semibold">Algo salió mal</h1>
            <p className="text-muted-foreground">
              Tuvimos un problema al cargar la página. Estamos revisándolo.
            </p>
            <button
              type="button"
              onClick={reset}
              className="bg-primary text-primary-foreground rounded-lg px-4 py-2 text-sm font-medium"
            >
              Intentar de nuevo
            </button>
          </main>
        </ThemeProvider>
      </body>
    </html>
  );
}
