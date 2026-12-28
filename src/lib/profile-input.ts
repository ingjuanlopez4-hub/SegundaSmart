import { z } from "zod";
import { customerPhone } from "./customer-phone";
import { pesosToCents } from "./money";

const text = (max: number) => z.string().trim().max(max, `Usa hasta ${max} caracteres`).transform(value => value || null);
const amount = z.string().trim().transform((value, context) => {
  if (!value) return null;
  const cents = pesosToCents(value);
  if (Number.isSafeInteger(cents) && cents <= 100_000_000) return cents;
  context.addIssue({ code: "custom", message: "Escribe un importe con hasta dos decimales" });
  return z.NEVER;
});

export const profileInput = z.object({
  businessId: z.string().cuid(),
  whatsapp: z.string().trim().max(30).transform((value, context) => {
    if (!value) return null;
    const phone = customerPhone(value);
    if (!phone) context.addIssue({ code: "custom", message: "Usa 10 dígitos para México o + y el código de país" });
    return phone || z.NEVER;
  }),
  hours: text(200), location: text(200), delivery: text(300), payments: text(200), layaway: text(300),
  attributionDays: z.coerce.number().int("Usa días completos").min(1, "Usa entre 1 y 90 días").max(90, "Usa entre 1 y 90 días"),
  service: amount, extra: amount, baseline: amount,
}).strict();

/** Enlace público para preguntar. La referencia y la ficha permiten reconocer la pieza al recibir el mensaje. */
export function inquiryUrl(whatsapp: string, piece?: { name: string; reference: string; url: string }) {
  const text = piece ? `Hola, me interesa ${piece.name} (${piece.reference}). ¿Sigue disponible?\n${piece.url}`
    : "Hola, vi su catálogo y quiero preguntar por una pieza.";
  return "https://wa.me/" + whatsapp.replace(/\D/g, "") + "?text=" + encodeURIComponent(text);
}
