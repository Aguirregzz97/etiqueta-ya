import type { FileError } from "@/lib/design-file/check-file";
import type { PlaceholderReason } from "@/lib/design-file/types";

export const FILE_ERROR_MESSAGES: Record<FileError, string> = {
  unsupported: "Formato no soportado. Usa PDF, PNG, JPG, SVG, AI o CDR.",
  "too-large":
    "El archivo pesa más de 50 MB. Intenta con una versión más ligera.",
};

export const PLACEHOLDER_TIPS: Record<PlaceholderReason, string> = {
  cdr: "Recibimos tu archivo CDR, pero no podemos mostrar su vista previa. Exporta a PDF desde CorelDRAW (Archivo → Exportar → PDF) para verla al instante. Revisaremos tu archivo antes de imprimir.",
  "ai-no-pdf":
    "No pudimos mostrar tu archivo AI. Guárdalo con «Crear archivo compatible con PDF» activado, o expórtalo a PDF.",
  unreadable:
    "No pudimos leer tu archivo. Revisa que no esté dañado ni protegido con contraseña.",
};

export const PLACEHOLDER_SHORT: Record<PlaceholderReason, string> = {
  cdr: "Exporta a PDF para ver tu etiqueta",
  "ai-no-pdf": "Guarda con compatibilidad PDF",
  unreadable: "No pudimos leer tu archivo",
};
