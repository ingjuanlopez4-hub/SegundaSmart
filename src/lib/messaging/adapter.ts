import { z } from "zod";
import { customerPhone } from "../customer-phone";

export const inboundMessage = z.object({
  /** Identificador del canal en el proveedor. Determina el negocio, nunca lo indica el mensaje. */
  channelExternalId: z.string().min(1).max(200),
  externalId: z.string().min(1).max(500),
  /** Identificador opaco de la persona. El proveedor puede no compartir su teléfono. */
  externalUserId: z.string().min(1).max(200),
  phone: z.string().max(30).nullable(),
  name: z.string().max(200).nullable(),
  /** Texto o pie de foto. */
  body: z.string().max(20_000).nullable(),
  photoId: z.string().trim().min(1).max(200).optional(),
  sentAt: z.date(),
}).strict();
export type InboundMessage = z.infer<typeof inboundMessage>;

export const deliveryUpdate = z.object({
  channelExternalId: z.string().min(1).max(200), externalId: z.string().min(1).max(500),
  status: z.enum(["enviado", "fallido", "entregado", "leído"]), occurredAt: z.date(),
  /** Clave del envío, si el canal la devuelve. Permite resolver un resultado incierto. */
  requestKey: z.string().max(200).optional(),
}).strict();
export type DeliveryUpdate = z.infer<typeof deliveryUpdate>;

/** La misma persona con otro identificador, por ejemplo al cambiar de número. */
export const identityChange = z.object({
  channelExternalId: z.string().min(1).max(200), previousUserId: z.string().min(1).max(200), externalUserId: z.string().min(1).max(200),
  phone: z.string().max(30).nullable().transform(value => customerPhone(value ?? "") || null),
}).strict();
export type IdentityChange = z.infer<typeof identityChange>;

export type ChannelEvents = {
  messages: InboundMessage[]; deliveries: DeliveryUpdate[]; identities: IdentityChange[];
  /** Elementos que no se pudieron interpretar. */
  skipped: number;
};

/** Un error lanzado por send significa resultado incierto: pudo haberse entregado. */
export type SendResult = { status: "aceptado"; externalId: string } | { status: "rechazado"; reason?: string };

export const maxPhotoBytes = 5 * 1024 * 1024;

export interface MessagingAdapter {
  downloadPhoto?: (channelExternalId: string, photoId: string) => Promise<Uint8Array | null>;
  /** Traduce un evento cuyo origen ya fue verificado. */
  parse(payload: unknown): ChannelEvents;
  send(message: { channelExternalId: string; externalUserId: string; body: string; requestKey: string }): Promise<SendResult>;
}
