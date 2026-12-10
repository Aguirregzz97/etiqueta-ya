// The shipping quote frozen on an order, as lines for staff (pure).
import { BOX_SIZES } from "@/lib/settings/schema";
import type { OrderShipping } from "./choices";

const mxn = (n: number) =>
  n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });
const num = (n: number) => n.toLocaleString("es-MX");

const BOX_NAME: Record<string, string> = {
  small: "chica",
  tabloid: "tabloide",
  large: "grande",
};
const SPEED = { standard: "Estándar", express: "Express" } as const;

/** "Estafeta · Estafeta Terrestre · Estándar, 3 días hábiles", costs, boxes. */
export function orderShippingLines(q: OrderShipping): string[] {
  const lines: string[] = [];
  if (q.source === "envia") {
    const days =
      q.days === null
        ? ""
        : q.days <= 1
          ? ", día siguiente"
          : `, ~${q.days} días`;
    lines.push(
      [q.carrierName, q.serviceName, `${SPEED[q.speed]}${days}`]
        .filter(Boolean)
        .join(" · "),
    );
    if (q.quoteMxn !== null)
      lines.push(
        `Cotización ${mxn(q.quoteMxn)} + extra ${mxn(q.extraMxn)} → cobrado ${mxn(q.mxn)}`,
      );
  }
  // Group equal boxes: "2 × caja grande 50 × 40 × 30 cm · 9.3 kg c/u".
  const groups = new Map<string, { n: number; text: string }>();
  for (const p of q.parcels) {
    const text = `caja ${BOX_NAME[p.box] ?? p.box} ${num(p.lengthCm)} × ${num(p.widthCm)} × ${num(p.heightCm)} cm · ${num(p.weightKg)} kg`;
    const g = groups.get(text);
    if (g) g.n++;
    else groups.set(text, { n: 1, text });
  }
  const order = (t: string) =>
    BOX_SIZES.findIndex((b) => t.startsWith(`caja ${BOX_NAME[b]}`));
  for (const g of [...groups.values()].sort(
    (a, b) => order(a.text) - order(b.text),
  ))
    lines.push(g.n > 1 ? `${g.n} × ${g.text} c/u` : `1 × ${g.text}`);
  return lines;
}
