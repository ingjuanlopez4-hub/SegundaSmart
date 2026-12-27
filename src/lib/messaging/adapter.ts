import { z } from "zod";

export const inboundMessage = z.object({
  /** Identificador del canal en el proveedor. Determina el negocio, nunca lo indica el mensaje. */
  channelExternalId: z.string().min(1).max(200),
  externalId: z.string().min(1).max(500),
  /** Identificador opaco de la persona. El proveedor puede no compartir su teléfono. */
  externalUserId: z.string().min(1).max(200),
  phone: z.string().max(30).nullable(),
  name: z.string().max(200).nullable(),
  /** Nulo si el mensaje no es de texto. */
  body: z.string().max(20_000).nullable(),
  sentAt: z.date(),
}).strict();
export type InboundMessage = z.infer<typeof inboundMessage>;

/** Un error lanzado por send significa resultado incierto: pudo haberse entregado. */
export type SendResult = { status: "aceptado"; externalId: string } | { status: "rechazado" };

export interface MessagingAdapter {
  /** Traduce un evento cuyo origen ya fue verificado. */
  parse(payload: unknown): InboundMessage[];
  send(message: { channelExternalId: string; externalUserId: string; body: string; requestKey: string }): Promise<SendResult>;
}
