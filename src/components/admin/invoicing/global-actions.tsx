"use client";

import {
  ChevronDownIcon,
  DownloadIcon,
  FileArchiveIcon,
  FileCodeIcon,
  FileTextIcon,
  ReceiptTextIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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

/**
 * The month's invoices in one ZIP: PDF + XML, only PDF or only XML. Plain
 * links: the browser downloads while staff keep working.
 */
export function MonthDownloadMenu({
  month,
  count,
}: {
  month: string;
  /** Valid invoices in the month (own and global). */
  count: number;
}) {
  const href = (tipo: string) =>
    `/api/admin/facturacion/${month}/facturas.zip?tipo=${tipo}`;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="outline" data-testid="invoicing-download" />}
      >
        <DownloadIcon data-icon="inline-start" />
        Descargar facturas
        <ChevronDownIcon data-icon="inline-end" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            {count} {count === 1 ? "factura" : "facturas"} del mes (ZIP)
          </DropdownMenuLabel>
          <DropdownMenuItem render={<a href={href("todo")} download />}>
            <FileArchiveIcon />
            PDF y XML
          </DropdownMenuItem>
          <DropdownMenuItem render={<a href={href("pdf")} download />}>
            <FileTextIcon />
            Solo PDF
          </DropdownMenuItem>
          <DropdownMenuItem render={<a href={href("xml")} download />}>
            <FileCodeIcon />
            Solo XML
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
