"use client";

import { FileTextIcon, Loader2Icon, UploadIcon } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { BillingResult } from "@/lib/invoicing/actions";
import type { BillingData } from "@/lib/invoicing/billing";
import {
  CFDI_USES,
  TAX_SYSTEMS,
  defaultUse,
  usesFor,
} from "@/lib/invoicing/catalogs";
import { cn } from "@/lib/utils";

type Field = keyof BillingData;

/**
 * Datos de facturación: RFC, name, CP, régimen, use and where the invoice
 * goes. "Sube tu constancia" reads the SAT's PDF on the device and fills
 * them in; the customer checks and saves. Saving checks them with the SAT.
 */
export function BillingForm({
  initial,
  emailPlaceholder,
  submitLabel,
  onSubmit,
  onDone,
  secondary,
}: {
  initial: BillingData;
  /** The address used when "Correo" is empty. */
  emailPlaceholder: string;
  submitLabel: string;
  onSubmit: (data: BillingData) => Promise<BillingResult>;
  onDone?: (message: string | undefined) => void;
  /** Another button beside the submit (Cancelar, Borrar). */
  secondary?: React.ReactNode;
}) {
  const [data, setData] = useState<BillingData>(initial);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // Régimenes the constancia lists (several: the customer picks one).
  const [found, setFound] = useState<string[] | null>(null);
  const [reading, setReading] = useState<
    "idle" | "reading" | "read" | "unreadable"
  >("idle");
  const fileRef = useRef<HTMLInputElement>(null);

  const set = <K extends Field>(key: K, value: BillingData[K]) => {
    setData((d) => {
      const next = { ...d, [key]: value };
      // A régimen that can't take the use picks one it can.
      if (
        key === "taxSystem" &&
        !usesFor(next.taxSystem).includes(next.cfdiUse as never)
      )
        next.cfdiUse = defaultUse(next.taxSystem);
      return next;
    });
    setErrors((e) => ({ ...e, [key]: undefined }));
    // Another RFC isn't the constancia's taxpayer: offer every régimen.
    if (key === "rfc") setFound(null);
  };

  const read = async (file: File) => {
    setReading("reading");
    try {
      const { readConstancia } =
        await import("@/lib/invoicing/read-constancia");
      const c = await readConstancia(file);
      if (!c || (!c.rfc && !c.legalName && !c.zip)) {
        setReading("unreadable");
        return;
      }
      setData((d) => {
        const taxSystem =
          c.taxSystems.length === 1 ? c.taxSystems[0] : d.taxSystem;
        return {
          ...d,
          rfc: c.rfc ?? d.rfc,
          legalName: c.legalName ?? d.legalName,
          zip: c.zip ?? d.zip,
          taxSystem,
          // Without a régimen yet (several to pick from), keep the use.
          cfdiUse:
            !taxSystem || usesFor(taxSystem).includes(d.cfdiUse as never)
              ? d.cfdiUse
              : defaultUse(taxSystem),
        };
      });
      setFound(c.taxSystems.length > 1 ? c.taxSystems : null);
      setErrors({});
      setReading("read");
    } catch (error) {
      console.error("billing: constancia unreadable:", error);
      setReading("unreadable");
    }
  };

  const submit = () => {
    setMessage(null);
    start(async () => {
      const result = await onSubmit(data);
      if (result.ok) onDone?.(result.message);
      else {
        setErrors(result.errors ?? {});
        setMessage(result.message ?? null);
      }
    });
  };

  const uses = data.taxSystem ? usesFor(data.taxSystem) : [];
  const systems = found
    ? TAX_SYSTEMS.filter((t) => found.includes(t.code))
    : TAX_SYSTEMS;

  return (
    <form
      className="space-y-5"
      data-testid="billing-form"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="bg-muted/40 flex flex-wrap items-center gap-3 rounded-xl border border-dashed p-4">
        <FileTextIcon aria-hidden className="text-brand-ink size-5 shrink-0" />
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-medium">
            ¿Tienes tu Constancia de Situación Fiscal?
          </p>
          <p className="text-muted-foreground text-xs">
            {reading === "read"
              ? "Listo: llenamos los datos con tu constancia. Revísalos antes de guardar."
              : reading === "unreadable"
                ? "No pudimos leer esa constancia. Escribe los datos a mano."
                : "Súbela en PDF y llenamos los datos por ti. Se lee en tu dispositivo; no la guardamos."}
          </p>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          data-testid="constancia-input"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void read(file);
            e.target.value = "";
          }}
        />
        <Button
          type="button"
          variant="outline"
          disabled={reading === "reading"}
          onClick={() => fileRef.current?.click()}
        >
          {reading === "reading" ? (
            <Loader2Icon
              data-icon="inline-start"
              className="motion-safe:animate-spin"
            />
          ) : (
            <UploadIcon data-icon="inline-start" />
          )}
          {reading === "reading" ? "Leyendo…" : "Subir constancia"}
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="RFC"
          value={data.rfc}
          onChange={(v) => set("rfc", v.toUpperCase())}
          error={errors.rfc}
          autoComplete="off"
          maxLength={13}
          testId="billing-rfc"
        />
        <TextField
          label="Código postal fiscal"
          value={data.zip}
          onChange={(v) => set("zip", v.replace(/\D/g, ""))}
          error={errors.zip}
          inputMode="numeric"
          maxLength={5}
          hint="El de tu constancia, no el de envío."
          testId="billing-zip"
        />
        <TextField
          className="sm:col-span-2"
          label="Nombre o razón social"
          value={data.legalName}
          onChange={(v) => set("legalName", v)}
          error={errors.legalName}
          hint="Tal como aparece en tu constancia, sin “S.A. de C.V.”."
          testId="billing-name"
        />
        <ChoiceField
          label="Régimen fiscal"
          value={data.taxSystem}
          placeholder="Elige tu régimen"
          options={systems.map((t) => ({
            value: t.code,
            label: `${t.code} · ${t.label}`,
          }))}
          onChange={(v) => set("taxSystem", v)}
          error={errors.taxSystem}
          hint={
            found
              ? "Tu constancia tiene varios: elige con el que vas a deducir."
              : undefined
          }
          testId="billing-tax-system"
        />
        <ChoiceField
          label="Uso del CFDI"
          value={data.cfdiUse}
          placeholder={data.taxSystem ? "Elige el uso" : "Primero el régimen"}
          options={CFDI_USES.filter((u) => uses.includes(u.code)).map((u) => ({
            value: u.code,
            label: `${u.code} · ${u.label}`,
          }))}
          onChange={(v) => set("cfdiUse", v)}
          error={errors.cfdiUse}
          disabled={!data.taxSystem}
          testId="billing-use"
        />
        <TextField
          className="sm:col-span-2"
          label="Correo para la factura (opcional)"
          value={data.email}
          onChange={(v) => set("email", v)}
          error={errors.email}
          type="email"
          placeholder={emailPlaceholder}
          testId="billing-email"
        />
      </div>

      {message ? (
        <p className="text-destructive text-sm" role="alert">
          {message}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={pending} data-testid="billing-save">
          {pending ? (
            <Loader2Icon
              data-icon="inline-start"
              className="motion-safe:animate-spin"
            />
          ) : null}
          {pending ? "Revisando con el SAT…" : submitLabel}
        </Button>
        {secondary}
      </div>
    </form>
  );
}

function TextField({
  label,
  value,
  onChange,
  error,
  hint,
  className,
  testId,
  ...input
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  hint?: string;
  className?: string;
  testId: string;
} & Omit<React.ComponentProps<typeof Input>, "value" | "onChange">) {
  return (
    <label className={cn("block space-y-1.5 text-sm", className)}>
      <span className="font-medium">{label}</span>
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        className={cn(error && "border-destructive")}
        data-testid={testId}
        {...input}
      />
      {error ? (
        <span className="text-destructive block text-xs">{error}</span>
      ) : hint ? (
        <span className="text-muted-foreground block text-xs">{hint}</span>
      ) : null}
    </label>
  );
}

function ChoiceField({
  label,
  value,
  placeholder,
  options,
  onChange,
  error,
  hint,
  disabled,
  testId,
}: {
  label: string;
  value: string;
  placeholder: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
  error?: string;
  hint?: string;
  disabled?: boolean;
  testId: string;
}) {
  return (
    <div className="space-y-1.5 text-sm">
      <span className="font-medium">{label}</span>
      <Select
        items={options}
        value={value || null}
        disabled={disabled}
        onValueChange={(v) => {
          if (typeof v === "string") onChange(v);
        }}
      >
        <SelectTrigger
          className={cn("w-full", error && "border-destructive")}
          aria-label={label}
          data-testid={testId}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error ? (
        <span className="text-destructive block text-xs">{error}</span>
      ) : hint ? (
        <span className="text-muted-foreground block text-xs">{hint}</span>
      ) : null}
    </div>
  );
}
