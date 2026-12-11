"use client";

import { DownloadIcon, ReceiptTextIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { staffIssueGlobal } from "@/lib/invoicing/actions";

/** "Emitir factura global" (or retry one that got no answer). */
export function IssueGlobalButton({
  month,
  retry,
  label,
}: {
  month: string;
  retry?: string;
  label: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  return (
    <div className="space-y-2">
      <Button
        disabled={pending}
        data-testid="issue-global"
        onClick={() =>
          start(async () => {
            const r = await staffIssueGlobal(month, retry);
            setMessage(
              r.ok
                ? r.message
                  ? { ok: true, text: r.message }
                  : null
                : { ok: false, text: r.message },
            );
            router.refresh();
          })
        }
      >
        <ReceiptTextIcon data-icon="inline-start" />
        {pending ? "Timbrando…" : label}
      </Button>
      {message ? (
        <p
          className={
            message.ok
              ? "text-muted-foreground text-sm"
              : "text-destructive text-sm"
          }
          role={message.ok ? "status" : "alert"}
        >
          {message.text}
        </p>
      ) : null}
    </div>
  );
}

/** The month's list as a CSV for the accountant. */
export function MonthCsvButton({
  fileName,
  rows,
}: {
  fileName: string;
  rows: string[][];
}) {
  return (
    <Button
      variant="outline"
      onClick={() => {
        const csv = rows
          .map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(","))
          .join("\r\n");
        // BOM: Excel opens the accents right.
        const url = URL.createObjectURL(
          new Blob(["﻿", csv], { type: "text/csv;charset=utf-8" }),
        );
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }}
    >
      <DownloadIcon data-icon="inline-start" />
      Descargar lista (CSV)
    </Button>
  );
}
