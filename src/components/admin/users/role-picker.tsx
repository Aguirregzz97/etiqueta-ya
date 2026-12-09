"use client";

import { ChevronDownIcon, Loader2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  changeUserRole,
  type RoleChangeResult,
} from "@/lib/admin/user-actions";
import { ROLES, isRole, roleLabel, type Role } from "@/lib/auth/roles";

/** What the new role means, said before the owner confirms. */
const ROLE_EFFECT: Record<Role, string> = {
  customer: "Ya no podrá entrar al panel; solo verá su cuenta y sus pedidos.",
  staff:
    "Podrá ver y mover pedidos, descargar archivos de impresión y ver los ajustes (sin editarlos).",
  owner:
    "Tendrá acceso completo: ventas, usuarios y editar los ajustes, igual que tú.",
};

const REFUSAL: Record<
  Exclude<RoleChangeResult, { ok: true }>["reason"],
  string
> = {
  self: "No puedes cambiar tu propio rol.",
  same: "Ya tiene ese rol.",
  stale:
    "Este rol cambió hace un momento en otra pestaña. Recarga la página para ver el actual.",
  gone: "Este usuario ya no existe. Recarga la página.",
  invalid: "No pudimos hacer este cambio. Recarga la página.",
  server: "No pudimos guardar el cambio. Intenta de nuevo.",
};

/** The role menu on one user's row, with a confirm step. Owner only. */
export function RolePicker({
  userId,
  name,
  email,
  role,
}: {
  userId: string;
  name: string;
  email: string;
  /** As stored: an unknown role shows as is and can still be changed. */
  role: string;
}) {
  const router = useRouter();
  const [target, setTarget] = useState<Role | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const confirm = () => {
    if (!target) return;
    start(async () => {
      const result = await changeUserRole(userId, role, target);
      if (result.ok) {
        setTarget(null);
        router.refresh();
      } else {
        setError(REFUSAL[result.reason]);
      }
    });
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="outline"
              size="sm"
              className="w-28 justify-between"
              aria-label={`Rol de ${name}: ${roleLabel(role)}`}
            />
          }
        >
          {roleLabel(role)}
          <ChevronDownIcon data-icon="inline-end" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-40">
          <DropdownMenuRadioGroup
            value={role}
            onValueChange={(value) => {
              if (isRole(value) && value !== role) {
                setError(null);
                setTarget(value);
              }
            }}
          >
            {ROLES.map((r) => (
              <DropdownMenuRadioItem key={r} value={r}>
                {roleLabel(r)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog
        open={target !== null}
        onOpenChange={(open) => {
          if (!open && !pending) setTarget(null);
        }}
      >
        <DialogContent data-testid="role-confirm">
          <DialogHeader>
            <DialogTitle>¿Cambiar el rol de {name}?</DialogTitle>
            <DialogDescription>
              {email} pasará de <strong>{roleLabel(role)}</strong> a{" "}
              <strong>{target ? roleLabel(target) : ""}</strong>.
            </DialogDescription>
          </DialogHeader>
          {target ? <p className="text-sm">{ROLE_EFFECT[target]}</p> : null}
          {error ? (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => setTarget(null)}
            >
              Cancelar
            </Button>
            <Button disabled={pending} onClick={confirm}>
              {pending ? (
                <Loader2Icon
                  aria-hidden
                  data-icon="inline-start"
                  className="motion-safe:animate-spin"
                />
              ) : null}
              Cambiar rol
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
