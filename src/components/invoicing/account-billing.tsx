"use client";

import { CheckCircle2Icon, PencilIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { deleteMyBilling, saveMyBilling } from "@/lib/invoicing/actions";
import { EMPTY_BILLING, type BillingData } from "@/lib/invoicing/billing";
import { cfdiUseLabel, taxSystemLabel } from "@/lib/invoicing/catalogs";
import { BillingForm } from "./billing-form";

/**
 * /cuenta/facturacion: saved, every order paid afterwards is
 * invoiced to them when it's delivered.
 */
export function AccountBilling({
  saved,
  accountEmail,
}: {
  saved: BillingData | null;
  accountEmail: string;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(saved === null);
  const [note, setNote] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (saved && !editing)
    return (
      <div className="space-y-4" data-testid="billing-saved">
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
          <dt className="text-muted-foreground">RFC</dt>
          <dd className="font-medium">{saved.rfc}</dd>
          <dt className="text-muted-foreground">Nombre</dt>
          <dd className="font-medium break-words">{saved.legalName}</dd>
          <dt className="text-muted-foreground">CP fiscal</dt>
          <dd className="font-medium">{saved.zip}</dd>
          <dt className="text-muted-foreground">Régimen</dt>
          <dd>
            {saved.taxSystem} · {taxSystemLabel(saved.taxSystem)}
          </dd>
          <dt className="text-muted-foreground">Uso</dt>
          <dd>
            {saved.cfdiUse} · {cfdiUseLabel(saved.cfdiUse)}
          </dd>
          <dt className="text-muted-foreground">Se envía a</dt>
          <dd className="break-all">{saved.email || accountEmail}</dd>
        </dl>
        {note ? (
          <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
            <CheckCircle2Icon aria-hidden className="size-4" />
            {note}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setEditing(true)}>
            <PencilIcon data-icon="inline-start" />
            Cambiar datos
          </Button>
          <Button
            variant="ghost"
            className="text-destructive"
            disabled={pending}
            onClick={() =>
              start(async () => {
                await deleteMyBilling();
                setEditing(true);
                router.refresh();
              })
            }
          >
            Borrar datos
          </Button>
        </div>
      </div>
    );

  return (
    <BillingForm
      initial={saved ?? EMPTY_BILLING}
      emailPlaceholder={accountEmail}
      submitLabel="Guardar datos de facturación"
      onSubmit={saveMyBilling}
      onDone={() => {
        setEditing(false);
        setNote("Guardado. El SAT confirmó tus datos.");
        router.refresh();
      }}
      secondary={
        saved ? (
          <Button
            variant="ghost"
            type="button"
            onClick={() => setEditing(false)}
          >
            Cancelar
          </Button>
        ) : null
      }
    />
  );
}
