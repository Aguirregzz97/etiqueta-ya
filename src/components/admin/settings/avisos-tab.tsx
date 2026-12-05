"use client";

import { PlusIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MAX_NOTIFY_EMAILS } from "@/lib/settings/schema";
import { cn } from "@/lib/utils";
import type { TabProps } from "./digital-tab";
import { Section } from "./fields";

export function AvisosTab({
  draft,
  setDraft,
  errors,
  disabled,
  serverNotifyEmails,
}: TabProps & { serverNotifyEmails: string[] }) {
  const emails = draft.avisos.notifyEmails;
  const set = (notifyEmails: string[]) =>
    setDraft({ ...draft, avisos: { notifyEmails } });
  const listError = errors["avisos.notifyEmails"];
  return (
    <Section
      title="Correo de pedido nuevo"
      description="Quién recibe el aviso cuando un cliente paga un pedido. Los correos al cliente no cambian."
    >
      {emails.length > 0 ? (
        <ul className="space-y-3" data-testid="notify-emails">
          {emails.map((email, i) => {
            const error = errors[`avisos.notifyEmails.${i}`];
            const id = `notify-email-${i}`;
            return (
              <li key={i} className="space-y-1.5">
                <label htmlFor={id} className="sr-only">
                  Correo {i + 1}
                </label>
                <div className="flex gap-2">
                  <Input
                    id={id}
                    type="email"
                    inputMode="email"
                    autoComplete="off"
                    placeholder="nombre@empresa.com"
                    value={email}
                    disabled={disabled}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? `${id}-error` : undefined}
                    onChange={(e) =>
                      set(emails.map((v, j) => (j === i ? e.target.value : v)))
                    }
                    className={cn(error && "border-destructive")}
                  />
                  {disabled ? null : (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label={`Quitar correo ${i + 1}`}
                      onClick={() => set(emails.filter((_, j) => j !== i))}
                    >
                      <Trash2Icon />
                    </Button>
                  )}
                </div>
                {error ? (
                  <p id={`${id}-error`} className="text-destructive text-xs">
                    {error}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p
          className="bg-muted/40 rounded-xl border p-4 text-sm text-pretty"
          data-testid="notify-emails-empty"
        >
          {serverNotifyEmails.length > 0 ? (
            <>
              Sin correos aquí, el aviso llega a{" "}
              <strong>{serverNotifyEmails.join(", ")}</strong> (configurado en
              el servidor).
            </>
          ) : (
            <>
              Sin correos aquí ni en el servidor: hoy{" "}
              <strong>nadie recibe el aviso</strong> de pedidos nuevos.
            </>
          )}
        </p>
      )}
      {listError ? (
        <p className="text-destructive text-xs">{listError}</p>
      ) : null}
      {disabled || emails.length >= MAX_NOTIFY_EMAILS ? null : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => set([...emails, ""])}
        >
          <PlusIcon />
          Agregar correo
        </Button>
      )}
    </Section>
  );
}
