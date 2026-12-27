import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { deliveryUpdate, identityChange, inboundMessage, type ChannelEvents } from "./adapter";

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
  system: z.object({ type: text, user_id: text.optional(), previous_user_id: text.optional(), wa_id: text.optional() }).optional(),
});
const status = z.object({ id: text, timestamp: time, status: text });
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
const phoneOf = (value: string | undefined) => value?.replace(/^\+?521(?=\d{10}$)/, "+52") ?? null;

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
      const person = contacts.find(c => from_user_id ? c.user_id === from_user_id : c.wa_id === from);
      keep(events.messages, inboundMessage.safeParse({ channelExternalId, externalId: id,
        // El teléfono solo identifica a la persona si el evento no trae su ID.
        externalUserId: from_user_id ?? person?.user_id ?? from, phone: phoneOf(from ?? person?.wa_id),
        name: person?.profile?.name ?? null, body: item.data.type === "text" ? item.data.text?.body ?? null : null, sentAt: timestamp }));
    }
    for (const raw of value.statuses) {
      const item = status.safeParse(raw);
      keep(events.deliveries, deliveryUpdate.safeParse(item.success ? { channelExternalId, externalId: item.data.id,
        status: deliveries[item.data.status], occurredAt: item.data.timestamp } : null));
    }
  }
  return events;
}
