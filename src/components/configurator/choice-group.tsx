"use client";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ChoiceGroupProps<T extends string | number> {
  title: string;
  help?: string;
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
  className?: string;
}

export function ChoiceGroup<T extends string | number>({
  title,
  help,
  options,
  value,
  onChange,
  className,
}: ChoiceGroupProps<T>) {
  return (
    <fieldset className={cn("space-y-2", className)}>
      <legend className="text-muted-foreground mb-2 text-xs font-semibold tracking-wide uppercase">
        {title}
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <Button
            key={String(option.id)}
            type="button"
            size="sm"
            variant={option.id === value ? "default" : "outline"}
            aria-pressed={option.id === value}
            onClick={() => onChange(option.id)}
          >
            {option.label}
          </Button>
        ))}
      </div>
      {help ? <p className="text-muted-foreground text-xs">{help}</p> : null}
    </fieldset>
  );
}
