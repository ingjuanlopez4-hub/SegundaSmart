import { z } from "zod";
import { customerPhone } from "./customer-phone";

// Sin dependencias de servidor: el formulario y la API comparten la validación.
const text = z.string().trim().max(300, "Usa hasta 300 caracteres");
export const profileFields = [
  ["hours", "Horario", "Lunes a sábado de 9 a 6"],
  ["location", "Ubicación", "Calle, colonia o referencia"],
  ["delivery", "Entrega", "En tienda o en un punto acordado"],
  ["payment", "Formas de pago", "Efectivo o transferencia"],
  ["reservations", "Apartados", "Con qué anticipo y por cuánto tiempo"],
] as const;

export const profileInput = z.object({
  businessId: z.string().cuid(),
  whatsapp: z.string().trim().max(30).refine(value => !value || customerPhone(value),
    "Usa 10 dígitos para México o + y el código de país").transform(customerPhone),
  hours: text, location: text, delivery: text, payment: text, reservations: text,
}).strict();

export type Profile = { whatsapp: string | null } & Record<typeof profileFields[number][0], string | null>;
export const profileSelect = { whatsapp: true, hours: true, location: true, delivery: true, payment: true, reservations: true } as const;

/** Abre un chat con la tienda. La referencia permite reconocer la pieza al recibir el mensaje. */
export function askUrl(whatsapp: string, piece?: { name: string; reference: string; url: string }) {
  const message = piece ? `Hola, me interesa ${piece.name} (${piece.reference}). ¿Sigue disponible?\n${piece.url}` : "Hola, vi tu catálogo y quiero preguntar por una pieza.";
  return `https://wa.me/${whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;
}
