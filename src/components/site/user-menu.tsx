"use client";

import {
  ChartColumnIcon,
  ClipboardListIcon,
  LogInIcon,
  LogOutIcon,
  PackageIcon,
  SlidersHorizontalIcon,
  UserIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signIn, signOut, useSession } from "@/lib/auth/client";
import { withAuthNotice, withoutAuthNotice } from "@/lib/auth/notice";
import { isStaffRole } from "@/lib/design-files/access";

/** Starts Google sign-in and comes back to the current page. */
export function startGoogleSignIn() {
  const here = withoutAuthNotice(
    `${window.location.pathname}${window.location.search}${window.location.hash}`,
  );
  return signIn.social({
    provider: "google",
    callbackURL: here,
    errorCallbackURL: withAuthNotice(here, "error"),
  });
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

export function UserMenu() {
  const { data: session, isPending, error } = useSession();
  const router = useRouter();
  const pathname = usePathname();

  // Keep the slot's width stable while the session loads.
  if (isPending) return <div aria-hidden className="size-9" />;

  // Signed out, or the session couldn't be loaded: offer sign-in.
  if (!session || error) {
    return (
      <Button
        variant="outline"
        onClick={() => void startGoogleSignIn()}
        aria-label="Iniciar sesión"
        className="max-sm:size-9 max-sm:px-0"
      >
        <LogInIcon />
        <span className="max-sm:sr-only">Iniciar sesión</span>
      </Button>
    );
  }

  const { name, email, image } = session.user;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="rounded-full"
            aria-label={`Cuenta de ${name}`}
          />
        }
      >
        {image ? (
          <Image
            src={image}
            alt=""
            width={32}
            height={32}
            className="size-8 rounded-full"
          />
        ) : (
          <span className="bg-primary text-primary-foreground flex size-8 items-center justify-center rounded-full text-xs font-semibold">
            {initials(name) || <UserIcon className="size-4" />}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            <span className="text-foreground block truncate text-sm font-medium">
              {name}
            </span>
            <span className="block truncate">{email}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link href="/cuenta" />}>
          <UserIcon />
          Mi cuenta
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link href="/cuenta#pedidos" />}>
          <PackageIcon />
          Mis pedidos
        </DropdownMenuItem>
        {isStaffRole((session.user as { role?: unknown }).role) ? (
          <>
            <DropdownMenuItem render={<Link href="/admin/pedidos" />}>
              <ClipboardListIcon />
              Pedidos (admin)
            </DropdownMenuItem>
            {(session.user as { role?: unknown }).role === "owner" ? (
              <DropdownMenuItem render={<Link href="/admin/ventas" />}>
                <ChartColumnIcon />
                Ventas (admin)
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem render={<Link href="/admin/ajustes" />}>
              <SlidersHorizontalIcon />
              Ajustes (admin)
            </DropdownMenuItem>
          </>
        ) : null}
        <DropdownMenuItem
          onClick={() =>
            void signOut({
              fetchOptions: {
                onSuccess: () => {
                  // /cuenta would redirect to /?auth=required, which reads as
                  // a nag right after a deliberate sign-out.
                  if (pathname === "/cuenta") router.replace("/");
                  else router.refresh();
                },
              },
            })
          }
        >
          <LogOutIcon />
          Cerrar sesión
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
