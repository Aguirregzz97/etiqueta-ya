import { ChevronDownIcon } from "lucide-react";
import type { FaqItem } from "@/lib/label-kinds";

/** Native <details>: no script, keyboard and screen-reader friendly. */
export function Faq({ items }: { items: FaqItem[] }) {
  return (
    <section aria-labelledby="faq-title" className="space-y-6">
      <h2
        id="faq-title"
        className="text-3xl font-semibold tracking-tight sm:text-4xl"
      >
        Preguntas frecuentes
      </h2>
      <div className="divide-y rounded-2xl border">
        {items.map((item) => (
          <details key={item.question} className="faq-item group px-5">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 font-medium [&::-webkit-details-marker]:hidden">
              {item.question}
              <ChevronDownIcon
                className="text-muted-foreground size-4 shrink-0 transition-transform group-open:rotate-180"
                aria-hidden
              />
            </summary>
            <p className="text-muted-foreground -mt-2 max-w-prose pb-4 text-pretty">
              {item.answer}
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}
