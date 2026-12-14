import { ChevronDownIcon } from "lucide-react";
import type { FaqItem } from "@/lib/label-kinds";

/** Native <details>: no script, keyboard and screen-reader friendly. The
 *  answer area clips while it animates open (globals.css), so the gap under
 *  an open question comes from the summary's padding, never a negative
 *  margin on the answer (that line would be cut off). */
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
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-medium transition-[padding] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-open:pb-2 motion-reduce:transition-none [&::-webkit-details-marker]:hidden">
              {item.question}
              <ChevronDownIcon
                className="text-muted-foreground size-4 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none"
                aria-hidden
              />
            </summary>
            <p className="text-muted-foreground max-w-prose pb-4 text-pretty">
              {item.answer}
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}
