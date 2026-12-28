import { z } from "zod";
import { inboundMessage, type MessagingAdapter, type SendResult } from "./adapter";

const events = z.object({ messages: z.array(inboundMessage.extend({ sentAt: z.coerce.date() })).max(100) }).strict();

/** Proveedor local sin red. Guarda en memoria lo que se habría enviado. */
export function simulatedAdapter(respond?: () => SendResult | Promise<SendResult>, downloadPhoto?: MessagingAdapter["downloadPhoto"]) {
  const sent: Parameters<MessagingAdapter["send"]>[0][] = [];
  const adapter: MessagingAdapter = {
    downloadPhoto,
    parse: payload => ({ messages: events.parse(payload).messages, deliveries: [], identities: [], skipped: 0 }),
    async send(message) {
      sent.push(message);
      return respond ? respond() : { status: "aceptado", externalId: "sim-" + message.requestKey };
    },
  };
  return { ...adapter, sent };
}
