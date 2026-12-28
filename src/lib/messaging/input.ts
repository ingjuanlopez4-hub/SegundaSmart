import { z } from "zod";
import { mexicoPhone } from "../phone";
import { requestKey } from "../validation";

export const replyInput = z.object({
  businessId: z.string().cuid(), conversationId: z.string().cuid(), requestKey,
  /** Borrador que el vendedor revisó antes de enviar. */
  draftId: z.string().cuid().optional(),
  body: z.string().trim().min(1, "Escribe un mensaje").max(4000, "Usa hasta 4000 caracteres"),
}).strict();

export const draftInput = z.object({ businessId: z.string().cuid(), conversationId: z.string().cuid() }).strict();

export const assistantInput = z.object({ businessId: z.string().cuid(), readsMessages: z.boolean() }).strict();

/** Opciones del formulario. El servidor acepta solo estas. */
export const reminderHours = { opensAt: [7, 8, 9, 10, 11, 12], closesAt: [16, 17, 18, 19, 20, 21], waitHours: [3, 6, 12, 20] } as const;
const oneOf = (hours: readonly number[]) => z.number().refine(value => hours.includes(value));
export const scheduleInput = z.object({ opensAt: oneOf(reminderHours.opensAt), closesAt: oneOf(reminderHours.closesAt), waitHours: oneOf(reminderHours.waitHours) }).strict();
export const remindersInput = z.object({ businessId: z.string().cuid(), reminders: z.boolean(), schedule: scheduleInput.optional() }).strict();
export const cancelInput = z.object({ businessId: z.string().cuid(), id: z.string().uuid() }).strict();

export const inquiryInput = z.object({
  businessId: z.string().cuid(), conversationId: z.string().cuid(), productId: z.string().cuid(),
}).strict();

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
