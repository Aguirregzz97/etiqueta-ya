import { MailCheckIcon, MailXIcon } from "lucide-react";
import { ResendButton } from "@/components/admin/resend-button";
import type { TimelineStep } from "@/lib/orders/timeline";

/** Under each admin timeline step: who moved the order and its email. */
export function staffStepDetails(step: TimelineStep) {
  return step.by ? (
    <div className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
      <span>
        {step.by}
        {step.note ? ` · a mano: ${step.note}` : ""}
      </span>
      {step.email.kind === "sent" ? (
        <span className="inline-flex items-center gap-1">
          <MailCheckIcon aria-hidden className="size-3.5 text-emerald-600" />
          Correo enviado
        </span>
      ) : step.email.kind === "failed" ? (
        <>
          <span className="text-destructive inline-flex items-center gap-1">
            <MailXIcon aria-hidden className="size-3.5" />
            Correo no enviado
            {step.email.resendEventId ? "" : " (superado)"}
          </span>
          {step.email.resendEventId ? (
            <ResendButton
              target={{ eventId: step.email.resendEventId }}
              label={`Reenviar correo: ${step.label}`}
            />
          ) : null}
          {step.email.error ? (
            <span className="text-destructive/80 basis-full break-words">
              {step.email.error}
            </span>
          ) : null}
        </>
      ) : null}
    </div>
  ) : null;
}
