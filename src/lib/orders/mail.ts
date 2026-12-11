import "server-only";
import { Resend } from "resend";
import { deliverableRecipients } from "./recipients";

export type SendResult = { ok: true } | { ok: false; error: string };

const MAX_ERROR = 200;

/** Sends one email through Resend. Never throws; errors come back short. */
export async function sendEmail(msg: {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  /** Where replies go (the sending address can't receive them). */
  replyTo?: string;
  /** Files to attach (an invoice's PDF and XML). */
  attachments?: { filename: string; content: Buffer }[];
}): Promise<SendResult> {
  // Outside production, test addresses (e2e orders use @example.com) never
  // reach Resend: the send counts as done, so flows behave the same without
  // spending quota. Production sends whatever it's given.
  const to =
    process.env.VERCEL_ENV === "production"
      ? Array.isArray(msg.to)
        ? msg.to
        : [msg.to]
      : deliverableRecipients(msg.to);
  if (to.length === 0) return { ok: true };
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, error: "Correo no configurado" };
  const from = process.env.ORDER_FROM_EMAIL ?? "onboarding@resend.dev";
  try {
    const { error } = await new Resend(key).emails.send({
      from: `EtiquetaYa <${from}>`,
      ...msg,
      to,
    });
    if (error) return { ok: false, error: error.message.slice(0, MAX_ERROR) };
    return { ok: true };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Error desconocido";
    return { ok: false, error: message.slice(0, MAX_ERROR) };
  }
}
