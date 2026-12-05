import "server-only";
import { Resend } from "resend";

export type SendResult = { ok: true } | { ok: false; error: string };

const MAX_ERROR = 200;

/** Sends one email through Resend. Never throws; errors come back short. */
export async function sendEmail(msg: {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
}): Promise<SendResult> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, error: "Correo no configurado" };
  const from = process.env.ORDER_FROM_EMAIL ?? "onboarding@resend.dev";
  try {
    const { error } = await new Resend(key).emails.send({
      from: `EtiquetaYa <${from}>`,
      ...msg,
    });
    if (error) return { ok: false, error: error.message.slice(0, MAX_ERROR) };
    return { ok: true };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Error desconocido";
    return { ok: false, error: message.slice(0, MAX_ERROR) };
  }
}
