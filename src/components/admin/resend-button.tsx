"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  resendCustomerEmail,
  resendShopEmail,
} from "@/lib/orders/admin-actions";

export function ResendButton({
  target,
  label,
}: {
  label: string;
  target: { eventId: string } | { orderId: string };
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  return (
    <span className="inline-flex items-center gap-2">
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        aria-label={label}
        onClick={() =>
          start(async () => {
            const result =
              "eventId" in target
                ? await resendCustomerEmail(target.eventId)
                : await resendShopEmail(target.orderId);
            setFailed(!result.ok);
            router.refresh();
          })
        }
      >
        {pending ? "Enviando…" : "Reenviar"}
      </Button>
      {failed ? (
        <span role="alert" className="text-destructive text-xs">
          No se pudo enviar.
        </span>
      ) : null}
    </span>
  );
}
