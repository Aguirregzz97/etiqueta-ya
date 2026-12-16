import { SearchIcon, XIcon } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { RolePicker } from "@/components/admin/users/role-picker";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireOwner } from "@/lib/admin/staff";
import {
  USERS_PAGE,
  USER_FILTERS,
  parseUserFilter,
  parseUserPage,
  type UserFilter,
} from "@/lib/admin/user-filters";
import { listUsers, type UserRow } from "@/lib/admin/users";
import { roleLabel } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Usuarios" };

const FILTER_LABEL: Record<UserFilter, string> = {
  todos: "Todos",
  personal: "Personal y dueños",
  clientes: "Clientes",
};

const joined = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "America/Monterrey",
});

function href(params: { q?: string; rol?: UserFilter; pagina?: number }) {
  const search = new URLSearchParams();
  if (params.q) search.set("q", params.q);
  if (params.rol && params.rol !== "todos") search.set("rol", params.rol);
  if (params.pagina && params.pagina > 1)
    search.set("pagina", String(params.pagina));
  const s = search.toString();
  return s ? `/admin/usuarios?${s}` : "/admin/usuarios";
}

/** Everyone who has signed in, and their role. Owner only. */
export default async function UsuariosPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; rol?: string; pagina?: string }>;
}) {
  const owner = await requireOwner();
  const params = await searchParams;
  const q = params.q?.trim().slice(0, 100) ?? "";
  const filter = parseUserFilter(params.rol);
  const page = parseUserPage(params.pagina);
  const { rows, total, counts } = await listUsers({ q, filter, page });
  const pages = Math.max(1, Math.ceil(total / USERS_PAGE));
  // Past the last page (an old link, fewer users now): show the last one.
  if (page > pages) redirect(href({ q, rol: filter, pagina: pages }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-3xl font-semibold tracking-tight">Usuarios</h1>
          <p className="text-muted-foreground max-w-2xl text-sm text-pretty">
            Todos los que han iniciado sesión. El personal ve pedidos y ajustes;
            los dueños además ven ventas, usuarios y editan los ajustes. El
            cambio aplica en su siguiente página.
          </p>
        </div>
        <form
          action="/admin/usuarios"
          role="search"
          className="relative w-full sm:w-80"
        >
          {filter !== "todos" ? (
            <input type="hidden" name="rol" value={filter} />
          ) : null}
          <SearchIcon
            aria-hidden
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
          />
          <Input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Buscar nombre o correo"
            aria-label="Buscar usuarios"
            className="pl-8"
          />
        </form>
      </div>

      <nav aria-label="Filtrar por rol" className="flex gap-6 border-b">
        {USER_FILTERS.map((f) => {
          const current = f === filter;
          return (
            <Link
              key={f}
              href={href({ q, rol: f })}
              aria-current={current ? "page" : undefined}
              className={cn(
                "-mb-px inline-flex items-center gap-2 border-b-2 pb-2.5 text-sm font-medium transition-colors",
                current
                  ? "border-foreground text-foreground"
                  : "text-muted-foreground hover:text-foreground border-transparent",
              )}
            >
              {FILTER_LABEL[f]}
              <span
                className={cn(
                  "rounded-full px-1.5 text-xs tabular-nums",
                  current ? "bg-foreground text-background" : "bg-muted",
                )}
              >
                {counts[f]}
              </span>
            </Link>
          );
        })}
      </nav>

      {q ? (
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          {total} {total === 1 ? "resultado" : "resultados"} para “{q}”
          <Link
            href={href({ rol: filter })}
            className="hover:text-foreground inline-flex items-center gap-1 underline-offset-4 hover:underline"
          >
            <XIcon aria-hidden className="size-3.5" />
            Borrar búsqueda
          </Link>
        </p>
      ) : null}

      {rows.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border border-dashed p-8 text-center text-sm">
          {q ? "Nadie coincide con esa búsqueda." : "Todavía no hay usuarios."}
        </p>
      ) : (
        <ul className="bg-card divide-y rounded-xl border" data-testid="users">
          {rows.map((u) => (
            <UserItem key={u.id} user={u} self={u.id === owner.userId} />
          ))}
        </ul>
      )}

      {pages > 1 ? (
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground tabular-nums">
            Página {page} de {pages}
          </span>
          <div className="flex gap-2">
            {page > 1 ? (
              <Link
                href={href({ q, rol: filter, pagina: page - 1 })}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Anterior
              </Link>
            ) : null}
            {page < pages ? (
              <Link
                href={href({ q, rol: filter, pagina: page + 1 })}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Siguiente
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function UserItem({ user, self }: { user: UserRow; self: boolean }) {
  return (
    <li
      className="flex flex-wrap items-center gap-3 px-4 py-3"
      data-testid={`user-${user.id}`}
    >
      {user.image ? (
        <Image
          src={user.image}
          alt=""
          width={36}
          height={36}
          className="size-9 rounded-full"
        />
      ) : (
        <span className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold">
          {initials(user.name)}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 font-medium">
          <span className="truncate">{user.name}</span>
          {self ? <Badge variant="secondary">Tú</Badge> : null}
        </p>
        <p className="text-muted-foreground truncate text-sm">{user.email}</p>
      </div>
      <p className="text-muted-foreground hidden text-xs sm:block">
        Desde {joined.format(user.createdAt)}
      </p>
      {self ? (
        // Owners can't change their own role: one owner always remains.
        <span
          className="text-muted-foreground w-28 text-center text-sm"
          title="No puedes cambiar tu propio rol"
        >
          {roleLabel(user.role)}
        </span>
      ) : (
        <RolePicker
          userId={user.id}
          name={user.name}
          email={user.email}
          role={user.role}
        />
      )}
    </li>
  );
}
