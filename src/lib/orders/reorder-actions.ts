"use server";

// "Pedir de nuevo" for a custom label: the configurator asks for the line's
// frozen options and design, then the customer edits it and adds it to the
// cart as a new line. Only for whoever placed the order.
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { KINDS } from "@/lib/cart/kinds";
import { getDb } from "@/lib/db";
import { orderLine } from "@/lib/db/schema";
import { getRequester } from "@/lib/design-files/server";
import { findOrderForRequester } from "./server";
import { orderLabel } from "./types";

const input = z.object({
  orderId: z.uuid(),
  position: z.number().int().min(0).max(999),
});

export type ReorderLineResult =
  | {
      ok: true;
      orderLabel: string;
      kind: "digital-label" | "laser-label";
      config: unknown;
    }
  | { ok: false };

export async function getReorderLine(
  orderId: unknown,
  position: unknown,
): Promise<ReorderLineResult> {
  const parsed = input.safeParse({ orderId, position });
  if (!parsed.success) return { ok: false };
  try {
    const order = await findOrderForRequester(
      parsed.data.orderId,
      await getRequester(),
    );
    if (!order || order.status !== "paid") return { ok: false };
    const [line] = await getDb()
      .select({ kind: orderLine.kind, config: orderLine.config })
      .from(orderLine)
      .where(
        and(
          eq(orderLine.orderId, order.id),
          eq(orderLine.position, parsed.data.position),
        ),
      )
      .limit(1);
    if (line?.kind !== "digital-label" && line?.kind !== "laser-label") {
      return { ok: false };
    }
    const kind = line.kind;
    const config = (KINDS[kind].newSchema ?? KINDS[kind].schema).safeParse(
      line.config,
    );
    if (!config.success) return { ok: false };
    return {
      ok: true,
      orderLabel: orderLabel(order.number),
      kind,
      config: config.data,
    };
  } catch (error) {
    console.error("orders: could not load a line to order again:", error);
    return { ok: false };
  }
}
