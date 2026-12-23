"use client";

import {
  ImagesIcon,
  LogInIcon,
  LogOutIcon,
  PackageIcon,
  ReceiptTextIcon,
  UserIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  OWNER_SECTIONS,
  STAFF_SECTIONS,
} from "@/components/admin/nav/admin-nav";
import { SECONDARY_BUTTON } from "@/components/site/secondary-button";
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
import { cn } from "@/lib/utils";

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

/** A small section title inside the menu. */
function MenuHeading({ children }: { children: React.ReactNode }) {
  return (
    <DropdownMenuLabel className="text-[0.7rem] font-semibold tracking-wide uppercase">
      {children}
    </DropdownMenuLabel>
  );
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
        className={cn(SECONDARY_BUTTON, "max-sm:size-9 max-sm:px-0")}
      >
        <LogInIcon />
        <span className="max-sm:sr-only">Iniciar sesión</span>
      </Button>
    );
  }

  const { name, email, image } = session.user;
  const role = (session.user as { role?: unknown }).role;
  const staff = isStaffRole(role);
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
        <DropdownMenuGroup>
          {staff ? <MenuHeading>Tu cuenta</MenuHeading> : null}
          <DropdownMenuItem render={<Link href="/cuenta" />}>
            <PackageIcon />
            Mis pedidos
          </DropdownMenuItem>
          <DropdownMenuItem render={<Link href="/cuenta/disenos" />}>
            <ImagesIcon />
            Mis diseños
          </DropdownMenuItem>
          {process.env.NEXT_PUBLIC_INVOICING === "1" ? (
            <DropdownMenuItem render={<Link href="/cuenta/facturacion" />}>
              <ReceiptTextIcon />
              Datos de facturación
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuGroup>
        {staff ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <MenuHeading>Panel</MenuHeading>
              {STAFF_SECTIONS.map((s) => (
                <DropdownMenuItem key={s.href} render={<Link href={s.href} />}>
                  <s.icon />
                  {s.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </>
        ) : null}
        {role === "owner" ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <MenuHeading>Dueño</MenuHeading>
              {OWNER_SECTIONS.map((s) => (
                <DropdownMenuItem key={s.href} render={<Link href={s.href} />}>
                  <s.icon />
                  {s.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </>
        ) : null}
        <DropdownMenuSeparator />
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
