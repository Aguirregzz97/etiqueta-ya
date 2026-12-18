import "server-only";
import { get } from "@vercel/blob";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { digitalLabelKind } from "@/lib/cart/kinds/digital-label";
import {
  laserLabelKind,
  type LaserLabelConfig,
} from "@/lib/cart/kinds/laser-label";
import { getDb } from "@/lib/db";
import { designFile, order, orderLine } from "@/lib/db/schema";
import { asPdfBox, type PdfBox } from "@/lib/design-file/pdf-box";
import type { DesignFormat } from "@/lib/design-file/types";
import { designsBlobToken } from "@/lib/design-files/server";
import type { LabelConfig } from "@/lib/configurator/types";
import { orderLabel } from "@/lib/orders/types";

/** A line's design file: where it is, and how a PDF/AI is read. */
export interface PrintDesign {
  pathname: string;
  format: DesignFormat;
  pdfBox: PdfBox;
}

export interface PrintSource {
  /** "EY-1042-1 Etiquetas personalizadas": the files' base name. */
  name: string;
  config: LabelConfig;
  /** The planilla settings it was priced with (unknown: validated later). */
  printSpec: unknown;
  /** The design file's row, when the line has one. */
  design: PrintDesign | null;
}

/** A paid order's line by position, with its design file; null otherwise. */
async function paidLine(orderId: string, position: string) {
  if (!z.uuid().safeParse(orderId).success) return null;
  const pos = Number(position);
  if (!Number.isInteger(pos) || pos < 0) return null;
  const db = getDb();
  const [row] = await db
    .select({
      number: order.number,
      status: order.status,
      kind: orderLine.kind,
      title: orderLine.title,
      config: orderLine.config,
      designFileId: orderLine.designFileId,
      printSpec: orderLine.printSpec,
    })
    .from(orderLine)
    .innerJoin(order, eq(order.id, orderLine.orderId))
    .where(and(eq(orderLine.orderId, orderId), eq(orderLine.position, pos)))
    .limit(1);
  if (!row || row.status !== "paid") return null;
  let design: PrintDesign | null = null;
  if (row.designFileId) {
    const [file] = await db
      .select({
        pathname: designFile.pathname,
        format: designFile.format,
        pdfBox: designFile.pdfBox,
      })
      .from(designFile)
      .where(eq(designFile.id, row.designFileId))
      .limit(1);
    if (file) {
      design = {
        pathname: file.pathname,
        format: file.format as DesignFormat,
        pdfBox: asPdfBox(file.pdfBox),
      };
    }
  }
  return {
    ...row,
    name: `${orderLabel(row.number)}-${pos + 1} ${row.title}`,
    design,
  };
}

/** A paid order's digital-label line, by position; null for anything else. */
export async function getPrintSource(
  orderId: string,
  position: string,
): Promise<PrintSource | null> {
  const line = await paidLine(orderId, position);
  if (!line || line.kind !== "digital-label") return null;
  const parsed = digitalLabelKind.schema.safeParse(line.config);
  if (!parsed.success) return null;
  return {
    name: line.name,
    config: parsed.data,
    printSpec: line.printSpec,
    design: line.design,
  };
}

export interface LaserPrintSource {
  name: string;
  config: LaserLabelConfig;
  printSpec: unknown;
  design: PrintDesign | null;
}

/** A paid order's laser-label line, by position; null for anything else. */
export async function getLaserPrintSource(
  orderId: string,
  position: string,
): Promise<LaserPrintSource | null> {
  const line = await paidLine(orderId, position);
  if (!line || line.kind !== "laser-label") return null;
  const parsed = laserLabelKind.schema.safeParse(line.config);
  if (!parsed.success) return null;
  return {
    name: line.name,
    config: parsed.data,
    printSpec: line.printSpec,
    design: line.design,
  };
}

/** The design file's bytes from Blob; null when missing or unreadable. */
export async function readDesignBytes(
  pathname: string,
): Promise<Uint8Array | null> {
  const token = designsBlobToken();
  if (!token) return null;
  try {
    const blob = await get(pathname, {
      access: "private",
      token,
      useCache: false,
    });
    if (!blob || blob.statusCode !== 200 || !blob.stream) return null;
    return new Uint8Array(await new Response(blob.stream).arrayBuffer());
  } catch (error) {
    console.error("print: design download failed:", error);
    return null;
  }
}
