import { Prisma } from "@prisma/client";
import type { z } from "zod";
import { db } from "../db";
import { customerPhone } from "../customer-phone";
import { replyInput } from "./input";
import { inboundMessage, type InboundMessage, type MessagingAdapter } from "./adapter";
import { captureInquiry } from "./capture";
import { recoverPhoto } from "./photo";
import { simulatedAdapter } from "./simulated";
import { whatsappAdapter } from "./whatsapp";

export class MessagingConflict extends Error {}
export type Provider = "simulado" | "whatsapp";

/** WhatsApp necesita el permiso de envío del servidor. Además cada tienda activa sus envíos. */
export function messagingAdapter(provider: Provider, environment: string | undefined = process.env.NODE_ENV): MessagingAdapter {
  if (provider === "simulado" && environment !== "production") return simulatedAdapter();
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  if (provider === "whatsapp" && token) return whatsappAdapter(token);
  throw new MessagingConflict("Este canal de mensajes no está disponible.");
}

/**
 * Guarda un mensaje una sola vez por canal e identificador externo. El negocio
 * sale del canal configurado. Registra al cliente solo si identifica una pieza
 * disponible. No concede permisos.
 */
export async function storeMessage(provider: Provider, input: InboundMessage, keepPhotoReference: boolean) {
  const message = inboundMessage.parse(input);
  const result = await db.$transaction(async tx => {
    const channel = await tx.messagingChannel.findUnique({
      where: { provider_externalId: { provider, externalId: message.channelExternalId } }, select: { id: true, businessId: true },
    });
    if (!channel) return "canal desconocido" as const;
    const { id: channelId, businessId } = channel;
    const { externalId, externalUserId, body } = message;
    // Escribir primero toma el bloqueo de SQLite antes de buscar duplicados.
    const conversation = await tx.conversation.upsert({
      where: { channelId_externalUserId: { channelId, externalUserId } },
      create: { businessId, channelId, externalUserId }, update: { externalUserId },
    });
    const key = { channelId, externalId };
    const existing = await tx.message.findUnique({
      where: { channelId_externalId: key }, select: { id: true, conversationId: true },
    });
    if (existing) {
      if (existing.conversationId !== conversation.id) return "duplicado" as const;
      return { businessId, messageId: existing.id, status: "duplicado" as const };
    }
    // Un reloj adelantado no debe ampliar la ventana de atención.
    const sentAt = new Date(Math.min(message.sentAt.getTime(), Date.now()));
    const saved = await tx.message.create({ data: { ...key, businessId, conversationId: conversation.id,
      photo: message.photoId ? { create: {
        pending: provider === "simulado" || keepPhotoReference ? { create: { mediaId: message.photoId } } : undefined,
      } } : undefined,
      direction: "entrante", status: "recibido", body, sentAt } });
    // Los eventos pueden llegar en desorden: solo el más reciente actualiza el contacto.
    let contact = conversation;
    if (!conversation.lastInboundAt || sentAt >= conversation.lastInboundAt) {
      const phone = customerPhone(message.phone ?? "") || conversation.phone;
      const customer = phone && !conversation.customerId
        ? await tx.customer.findUnique({ where: { businessId_phone: { businessId, phone } }, select: { id: true } }) : null;
      contact = await tx.conversation.update({ where: { id: conversation.id }, data: {
        lastInboundAt: sentAt, phone, name: message.name ?? conversation.name,
        customerId: conversation.customerId ?? customer?.id,
      } });
    }
    await captureInquiry(tx, { ...contact, conversationId: conversation.id, messageId: saved.id, body, sentAt });
    return { businessId, messageId: saved.id, status: "guardado" as const };
  });
  if (typeof result === "string") return result;
  return { status: result.status, photo: message.photoId ? { businessId: result.businessId, messageId: result.messageId } : null };
}

export async function receiveMessage(provider: Provider, input: InboundMessage, downloadPhoto?: MessagingAdapter["downloadPhoto"]) {
  const result = await storeMessage(provider, input, !!downloadPhoto);
  if (typeof result === "string") return result;
  if (result.photo && downloadPhoto) {
    await recoverPhoto(result.photo.businessId, result.photo.messageId, provider, downloadPhoto);
  }
  return result.status;
}

export const serviceWindowMs = 24 * 60 * 60 * 1000;
type AdapterFor = (provider: Provider) => MessagingAdapter;
type Contact = { businessId: string; customerId: string | null; phone: string | null };

/** Quien se registró después de escribir todavía no está enlazado: también se busca por teléfono. */
export function linkedCustomer(tx: Prisma.TransactionClient, { businessId, customerId, phone }: Contact) {
  if (!customerId && !phone) return null;
  return tx.customer.findFirst({
    where: customerId ? { businessId, id: customerId } : { businessId, phone: phone! },
    select: { id: true, name: true, phone: true },
  });
}

/** Motivo por el que no se puede responder, o null. La pantalla y el envío usan la misma regla. */
export async function replyBlock(tx: Prisma.TransactionClient, conversation: Contact & {
  lastInboundAt: Date | null; channel: { sendingEnabled: boolean; provider: string };
}, adapterFor: AdapterFor = messagingAdapter) {
  const { businessId, channel, lastInboundAt } = conversation;
  if (!channel.sendingEnabled) return "Los envíos están desactivados en este canal.";
  if (!lastInboundAt || Date.now() - lastInboundAt.getTime() >= serviceWindowMs)
    return "Pasaron 24 horas desde el último mensaje del cliente.";
  const customer = await linkedCustomer(tx, conversation);
  const consent = customer && await tx.customerConsent.findFirst({
    where: { businessId, customerId: customer.id, purpose: "Seguimiento" }, orderBy: { id: "desc" }, select: { granted: true },
  });
  if (consent?.granted === false) return "El cliente solicitó la baja de seguimiento.";
  // Un cambio de número conserva la ficha anterior. Si el destino ya tiene
  // otra ficha, no podemos asumir que sus permisos sean los del cliente original.
  if (customer && conversation.phone && customer.phone !== conversation.phone) {
    const other = await tx.customer.findUnique({
      where: { businessId_phone: { businessId, phone: conversation.phone } }, select: { id: true },
    });
    if (other) return "El número actual pertenece a otra ficha. Revisa el contacto en Clientes.";
  }
  try {
    adapterFor(channel.provider as Provider);
  } catch (error) {
    if (error instanceof MessagingConflict) return error.message;
    throw error;
  }
  return null;
}

type Conversation = Prisma.ConversationGetPayload<{ include: { channel: true } }>;
type SendOptions = {
  origin?: "manual" | "borrador" | "seguimiento";
  /** Oportunidad que motiva el mensaje. Sin ella se usa la única abierta del cliente. */
  opportunityId?: string;
  /** Última revisión dentro de la transacción que registra el envío. Rechaza con MessagingConflict. */
  guard?: (tx: Prisma.TransactionClient, conversation: Conversation) => Promise<void>;
};

/** Oportunidades abiertas a las que corresponde el mensaje. Con varias posibles y sin pieza indicada no se adivina. */
async function relatedOpportunities(tx: Prisma.TransactionClient, conversation: Contact, pieces: string[], opportunityId?: string) {
  const customer = await linkedCustomer(tx, conversation);
  if (!customer) return [];
  const open = await tx.opportunity.findMany({ select: { id: true, productId: true }, where: { businessId: conversation.businessId,
    customerId: customer.id, id: opportunityId, status: { notIn: ["Perdida", "Cancelada", "Ganada"] } } });
  const mentioned = open.filter(o => pieces.includes(o.productId));
  return mentioned.length ? mentioned : open.length === 1 && !pieces.length ? open : [];
}

/**
 * Respuesta aprobada por una persona. Se registra antes de llamar al proveedor. Repetir la clave
 * devuelve el registro sin reenviar, incluso si el resultado fue incierto.
 */
export async function sendReply(user: { id: string; businessId: string }, input: Omit<z.input<typeof replyInput>, "businessId">,
  adapterFor: AdapterFor = messagingAdapter, { origin, opportunityId, guard }: SendOptions = {}) {
  const { conversationId, requestKey, body, draft } = replyInput.omit({ businessId: true }).parse(input);
  const { businessId, id: actorId } = user;
  const where = { businessId_requestKey: { businessId, requestKey } };
  const replay = async (tx: Prisma.TransactionClient) => {
    const prior = await tx.message.findUnique({ where });
    if (prior && (prior.conversationId !== conversationId || prior.body !== body || prior.actorId !== actorId))
      throw new MessagingConflict("La solicitud ya se usó con otros datos.");
    return prior;
  };
  const prepared = await db.$transaction(async tx => {
    const prior = await replay(tx);
    if (prior) return { prior };
    const conversation = await tx.conversation.findFirst({ where: { businessId, id: conversationId }, include: { channel: true } });
    if (!conversation) throw new MessagingConflict("Conversación no disponible.");
    const blocked = await replyBlock(tx, conversation, adapterFor);
    if (blocked) throw new MessagingConflict(blocked);
    const pieces = draft?.pieces ?? [];
    for (const { id, priceCents } of pieces)
      if (!await tx.product.count({ where: { businessId, id, priceCents, status: "AVAILABLE", reservation: null } }))
        throw new MessagingConflict("Una pieza del borrador cambió de precio o ya no está disponible. Actualiza los mensajes.");
    await guard?.(tx, conversation);
    const { channel, externalUserId } = conversation;
    const adapter = adapterFor(channel.provider as Provider);
    const message = await tx.message.create({ data: { businessId, channelId: channel.id, conversationId, requestKey, actorId, body,
      direction: "saliente", status: "pendiente", sentAt: new Date() } });
    const related = await relatedOpportunities(tx, conversation, pieces.map(p => p.id), opportunityId);
    if (related.length) await tx.intervention.createMany({ data: related.map(({ id }) => ({
      messageId: message.id, businessId, opportunityId: id, origin: origin ?? (draft ? "borrador" : "manual") })) });
    return { message, adapter, channelExternalId: channel.externalId, externalUserId };
  }).catch(async error => {
    // Otra solicitud con la misma clave pudo ganar entre la lectura y la escritura.
    if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
    const prior = await replay(db);
    if (!prior) throw error;
    return { prior };
  });
  if ("prior" in prepared) return { ...prepared.prior!, reason: undefined };
  const { message, adapter, channelExternalId, externalUserId } = prepared;
  const result = await adapter.send({ channelExternalId, externalUserId, body, requestKey })
    .catch(() => ({ status: "incierto" as const }));
  // El aviso de entrega pudo confirmar el envío antes que esta respuesta: no se sobrescribe.
  await db.message.updateMany({ where: { id: message.id, businessId, status: "pendiente" }, data: {
    status: result.status, externalId: result.status === "aceptado" ? result.externalId : null,
  } });
  const saved = await db.message.findUniqueOrThrow({ where: { id: message.id } });
  // Una consulta contestada deja de estar pendiente de respuesta.
  if (saved.status === "aceptado") await db.opportunity.updateMany({
    where: { businessId, status: "Nueva", interventions: { some: { messageId: message.id } } }, data: { status: "Contactada", nextAction: null } });
  return { ...saved, reason: result.status === "rechazado" ? result.reason : undefined };
}
