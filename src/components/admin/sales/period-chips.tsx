import Link from "next/link";
import { PERIODS, type PeriodId } from "@/lib/sales/periods";
import { cn } from "@/lib/utils";

/**
 * The period presets. A soft navigation: the page keeps today's numbers on
 * screen until the new ones arrive, then they count over to them.
 */
export function PeriodChips({ active }: { active: PeriodId }) {
  return (
    <nav aria-label="Periodo" className="-mx-1 overflow-x-auto px-1">
      <ul className="bg-muted/60 flex w-max gap-1 rounded-full p-1">
        {PERIODS.map((p) => {
          const current = p.id === active;
          return (
            <li key={p.id}>
              <Link
                href={`/admin/ventas?periodo=${p.id}`}
                scroll={false}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "inline-flex h-8 items-center rounded-full px-3.5 text-sm font-medium whitespace-nowrap transition-colors duration-200",
                  current
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {p.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
