import { downloadWhatsAppPhoto } from "./whatsapp-photo";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { deliveryUpdate, identityChange, inboundMessage, type ChannelEvents, type MessagingAdapter, type SendResult } from "./adapter";

/** HMAC-SHA256 de los bytes recibidos, antes de interpretar el JSON. */
export function validSignature(body: Uint8Array, header: string | null, secret: string) {
  const match = /^sha256=([0-9a-f]{64})$/i.exec(header ?? "");
  if (!match || !secret) return false;
  return timingSafeEqual(createHmac("sha256", secret).update(body).digest(), Buffer.from(match[1], "hex"));
}

const text = z.string().min(1);
const time = z.string().regex(/^\d{1,12}$/).transform(value => new Date(Number(value) * 1000));
const contact = z.object({ wa_id: text.optional(), user_id: text.optional(), profile: z.object({ name: text.optional() }).optional() });
const message = z.object({
  id: text, timestamp: time, type: text, from: text.optional(), from_user_id: text.optional(),
  text: z.object({ body: z.string() }).optional(),
  image: z.object({ id: text.max(200), caption: z.string().optional() }).optional().catch(undefined),
  system: z.object({ type: text, user_id: text.optional(), previous_user_id: text.optional(), wa_id: text.optional() }).optional(),
});
const status = z.object({ id: text, timestamp: time, status: text, biz_opaque_callback_data: z.string().optional() });
const envelope = z.object({
  object: z.literal("whatsapp_business_account"),
  entry: z.array(z.object({ changes: z.array(z.object({ field: z.string(), value: z.unknown() })) })),
});
const messagesValue = z.object({
  metadata: z.object({ phone_number_id: text }),
  contacts: z.array(z.unknown()).default([]), messages: z.array(z.unknown()).default([]), statuses: z.array(z.unknown()).default([]),
});
const deliveries: Record<string, string> = { sent: "enviado", delivered: "entregado", read: "leído", played: "leído", failed: "fallido" };

// Algunos números móviles de México todavía llegan con un 1 después del 52.
function phoneOf(value: string | undefined) {
  if (!value || !/^\+?\d{1,15}$/.test(value)) return null;
  // Meta entrega el código de país incluso cuando omite el signo +.
  return "+" + value.replace(/^\+/, "").replace(/^521(?=\d{10}$)/, "52");
}

/**
 * Traduce el evento `messages` de Cloud API. Un elemento que no se entiende se
 * omite y se cuenta: rechazar el lote haría que Meta lo reenviara durante días.
 */
export function parseWhatsApp(payload: unknown): ChannelEvents {
  const events: ChannelEvents = { messages: [], deliveries: [], identities: [], skipped: 0 };
  const keep = <T>(list: T[], result: { success: true; data: T } | { success: false }) => {
    if (result.success) list.push(result.data);
    else events.skipped += 1;
  };
  const root = envelope.safeParse(payload);
  if (!root.success) return { ...events, skipped: 1 };
  for (const change of root.data.entry.flatMap(entry => entry.changes)) {
    if (change.field !== "messages") continue;
    const parsed = messagesValue.safeParse(change.value);
    if (!parsed.success) { events.skipped += 1; continue; }
    const value = parsed.data;
    const channelExternalId = value.metadata.phone_number_id;
    const contacts = value.contacts.flatMap(item => { const c = contact.safeParse(item); return c.success ? [c.data] : []; });
    for (const raw of value.messages) {
      const item = message.safeParse(raw);
      if (!item.success) { events.skipped += 1; continue; }
      const { id, from, from_user_id, system, timestamp } = item.data;
      if (item.data.type === "system") {
        keep(events.identities, identityChange.safeParse({ channelExternalId, externalUserId: system?.user_id,
          previousUserId: system?.previous_user_id, phone: phoneOf(system?.wa_id) }));
        continue;
      }
      const image = item.data.type === "image" ? item.data.image : undefined;
      const person = contacts.find(c => from_user_id ? c.user_id === from_user_id : c.wa_id === from);
      keep(events.messages, inboundMessage.safeParse({ channelExternalId, externalId: id,
        // El teléfono solo identifica a la persona si el evento no trae su ID.
        externalUserId: from_user_id ?? person?.user_id ?? from, phone: phoneOf(from ?? person?.wa_id),
        name: person?.profile?.name ?? null, sentAt: timestamp, photoId: image?.id,
        body: (item.data.type === "text" ? item.data.text?.body : image?.caption) ?? null }));
    }
    for (const raw of value.statuses) {
      const item = status.safeParse(raw);
      keep(events.deliveries, deliveryUpdate.safeParse(item.success ? { channelExternalId, externalId: item.data.id,
        status: deliveries[item.data.status], occurredAt: item.data.timestamp, requestKey: item.data.biz_opaque_callback_data } : null));
    }
  }
  return events;
}

const accepted = z.object({ messages: z.array(z.object({ id: text })).min(1) });
const failure = z.object({ error: z.object({ code: z.number().int() }) });
// Meta los describe como fallas temporales o desconocidas: el mensaje pudo salir.
const uncertain = new Set([1, 2, 131000, 131016, 133004]);
const reasons: [number[], string][] = [
  [[131047], "Pasaron 24 horas desde el último mensaje del cliente."],
  [[131030], "El número de prueba solo escribe a los teléfonos autorizados en Meta."],
  [[131042], "Revisa la forma de pago de WhatsApp en Meta."],
  [[4, 80007, 130429, 131056], "Se enviaron demasiados mensajes. Espera unos minutos."],
  [[10, 190, 200, 131005], "El permiso de envío no es válido o venció. Avisa a quien administra SegundaSmart."],
];

/** Envío de texto por Cloud API. No reintenta: Meta no ofrece una clave que evite duplicados. */
export function whatsappAdapter(token: string): MessagingAdapter {
  return {
    parse: parseWhatsApp,
    downloadPhoto: (channel, id) => downloadWhatsAppPhoto(token, channel, id),
    async send({ channelExternalId, externalUserId, body, requestKey }): Promise<SendResult> {
      // El ID de persona lleva país y punto. Sin él la conversación se identificó por teléfono.
      const recipient = externalUserId.includes(".") ? { recipient: externalUserId } : { to: "+" + externalUserId.replace(/\D/g, "") };
      const response = await fetch(`https://graph.facebook.com/v27.0/${encodeURIComponent(channelExternalId)}/messages`, {
        method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15_000),
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", ...recipient, type: "text",
          text: { preview_url: false, body }, biz_opaque_callback_data: requestKey }),
      });
      const payload: unknown = await response.json();
      if (response.ok) return { status: "aceptado", externalId: accepted.parse(payload).messages[0].id };
      const { code } = failure.parse(payload).error;
      // Solo el código: la respuesta puede incluir teléfonos.
      console.warn("WhatsApp no aceptó un mensaje", { http: response.status, code });
      if (response.status >= 500 || uncertain.has(code)) throw new Error("Resultado incierto");
      return { status: "rechazado", reason: reasons.find(([codes]) => codes.includes(code))?.[1] };
    },
  };
}

export function configuredPhotoDownload() {
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  return process.env.WHATSAPP_DOWNLOAD_PHOTOS === "1" && token ? whatsappAdapter(token).downloadPhoto : undefined;
}
