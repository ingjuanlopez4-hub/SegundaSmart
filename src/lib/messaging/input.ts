import { z } from "zod";
import { mexicoPhone } from "../phone";
import { requestKey } from "../validation";

export const replyInput = z.object({
  businessId: z.string().cuid(), conversationId: z.string().cuid(), requestKey,
  body: z.string().trim().min(1, "Escribe un mensaje").max(4000, "Usa hasta 4000 caracteres"),
  /** Piezas ofrecidas por el borrador. Al enviar deben seguir disponibles al mismo precio. */
  draft: z.object({ pieces: z.array(z.object({ id: z.string().cuid(), priceCents: z.number().int().positive() }).strict()).max(5) }).strict().optional(),
}).strict();

export const inquiryInput = z.object({
  businessId: z.string().cuid(), conversationId: z.string().cuid(), productId: z.string().cuid("Elige una pieza"), requestKey,
}).strict();

export const followUpHours = [2, 4, 8, 20] as const;
export const scheduleInput = z.object({
  businessId: z.string().cuid(), conversationId: z.string().cuid(), opportunityId: z.string().cuid("Elige una pieza"), requestKey,
  hours: z.number().int().refine(value => followUpHours.some(option => option === value), "Elige un plazo"),
  body: z.string().trim().min(1, "Escribe un mensaje").max(1000, "Usa hasta 1000 caracteres"),
}).strict();
export const cancelInput = z.object({ businessId: z.string().cuid(), id: requestKey }).strict();

const phoneNumberId = z.string().trim().regex(/^\d{5,30}$/, "El identificador tiene solo números")
  .refine(value => !mexicoPhone(value.replace(/^521(?=\d{10}$)/, "52")), "Escribe el identificador del número, no el teléfono");
export const unlinkInput = z.object({ businessId: z.string().cuid(), externalId: phoneNumberId }).strict();
export const sendingInput = unlinkInput.extend({ sendingEnabled: z.boolean() }).strict();
export const channelInput = unlinkInput.extend({
  code: z.string().trim().min(1, "Escribe el código de alta").max(200, "El código de alta no es válido"),
}).strict();

export const photoRetryInput = z.object({
  businessId: z.string().cuid(), failures: z.number().int().min(0).max(2),
}).strict();
