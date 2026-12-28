import type { Prisma } from "@prisma/client";
import { linkedCustomer, MessagingConflict } from ".";
import { closed } from "../crm-input";
import { db } from "../db";
import { getProductIdFromPublicUrl, normalizeProductReference } from "../product-reference";

type Tx = Prisma.TransactionClient;
const maxPieces = 3;
const available = { status: "AVAILABLE", reservation: null } as const;

/** Referencias y enlaces del catálogo escritos en un mensaje. El texto es un dato, no una instrucción. */
export function mentionsIn(body: string | null, slug: string) {
  const text = body ?? "";
  const ids = (text.match(/https?:\/\/[^\s<>"]+/gi) ?? []).flatMap(url => getProductIdFromPublicUrl(url.replace(/[).,;!?]+$/, ""), slug) ?? []);
  const references = (text.match(/\bPZ[- ]?[A-Z0-9]{6,40}\b/gi) ?? []).map(normalizeProductReference);
  return { ids: [...new Set(ids)].slice(0, maxPieces), references: [...new Set(references)].slice(0, maxPieces) };
}

/** Piezas de la tienda mencionadas en un mensaje, en cualquier estado. */
export async function mentionedPieces(tx: Tx, businessId: string, body: string | null) {
  const { slug } = await tx.business.findUniqueOrThrow({ where: { id: businessId }, select: { slug: true } });
  const { ids, references } = mentionsIn(body, slug);
  if (!ids.length && !references.length) return [];
  return tx.product.findMany({ where: { businessId, OR: [{ id: { in: ids } }, { reference: { in: references } }] },
    orderBy: { id: "asc" }, take: maxPieces,
    select: { id: true, priceCents: true, status: true, reservation: { select: { productId: true } } } });
}

type Contact = { id: string; businessId: string; customerId: string | null; phone: string | null; name: string | null };
type Origin = { requestKey: string; actorId: string; owner: string; note: string; at: Date };

/** Relaciona una conversación con la oportunidad de la pieza y registra el contacto una sola vez. */
async function attach(tx: Tx, conversation: Contact, piece: { id: string; priceCents: number }, origin: Origin) {
  const { businessId, id: conversationId, phone } = conversation;
  let customer = await linkedCustomer(tx, conversation);
  if (!customer) {
    if (!phone) return null;
    const name = conversation.name?.trim().slice(0, 60) ?? "";
    customer = await tx.customer.create({ data: { businessId, phone, name: name.length >= 2 ? name : phone, lastContactAt: origin.at },
      select: { id: true, name: true, phone: true } });
  } else await tx.customer.updateMany({ where: { id: customer.id, businessId, lastContactAt: { lt: origin.at } }, data: { lastContactAt: origin.at } });
  await tx.conversation.updateMany({ where: { id: conversationId, businessId, customerId: null }, data: { customerId: customer.id } });

  const pair = { businessId, customerId: customer.id, productId: piece.id };
  const opportunity = await tx.opportunity.upsert({
    where: { businessId_customerId_productId: pair }, update: {},
    create: { ...pair, owner: origin.owner, origin: "WhatsApp", amountCents: piece.priceCents, status: "Nueva", nextAction: "Responder consulta de WhatsApp" },
  });
  const link = { conversationId, opportunityId: opportunity.id };
  await tx.inquiry.upsert({ where: { conversationId_opportunityId: link }, update: {}, create: { ...link, businessId } });
  const { requestKey, actorId, owner, note, at } = origin;
  // Una decisión de cierre es del vendedor: la nueva consulta no la revierte.
  if (!closed(opportunity.status)) await tx.contactEvent.create({ data: { businessId, requestKey, fingerprint: requestKey,
    opportunityId: opportunity.id, actorId, owner, note, status: opportunity.status, createdAt: at } });
  return opportunity.id;
}

/**
 * Captura automática dentro de la transacción que guarda el mensaje. Solo actúa
 * si nombra una pieza disponible de la tienda. No concede permisos de contacto.
 */
export async function captureInquiry(tx: Tx, conversation: Contact, message: { id: string; body: string | null; sentAt: Date }) {
  for (const piece of await mentionedPieces(tx, conversation.businessId, message.body)) {
    if (piece.status !== "AVAILABLE" || piece.reservation) continue;
    // El primer contacto crea la ficha: se relee para la siguiente pieza.
    const { customerId } = await tx.conversation.findUniqueOrThrow({ where: { id: conversation.id }, select: { customerId: true } });
    await attach(tx, { ...conversation, customerId }, piece, { requestKey: `mensaje:${message.id}:${piece.id}`,
      actorId: "sistema", owner: "Sin asignar", note: "Preguntó por WhatsApp", at: message.sentAt });
  }
}

/** Al aceptarse una respuesta sugerida, la pieza que trata queda como contactada. */
export async function recordAnswer(user: { id: string; businessId: string; name?: string }, conversationId: string, messageId: string, pieces: { id: string; priceCents: number }[]) {
  const { businessId } = user;
  await db.$transaction(async tx => {
    await tx.conversation.updateMany({ where: { id: conversationId, businessId }, data: { businessId } });
    for (const piece of pieces) {
      const conversation = await tx.conversation.findFirstOrThrow({ where: { id: conversationId, businessId } });
      const id = await attach(tx, conversation, piece, { requestKey: `respuesta:${messageId}:${piece.id}`, actorId: user.id,
        owner: user.name ?? "Responsable", note: "Respuesta enviada con sugerencia", at: new Date() });
      if (id) await tx.opportunity.updateMany({ where: { id, businessId, status: "Nueva" }, data: { status: "Contactada", nextAction: null, owner: user.name } });
    }
  });
}

/** El vendedor indica por qué pieza preguntan cuando el mensaje no la nombra. */
export async function linkInquiry(user: { id: string; businessId: string; name: string }, conversationId: string, productId: string) {
  const { businessId } = user;
  return db.$transaction(async tx => {
    // Escribir primero serializa dos vínculos simultáneos.
    const { count } = await tx.conversation.updateMany({ where: { id: conversationId, businessId }, data: { businessId } });
    if (!count) throw new MessagingConflict("Conversación no disponible.");
    const conversation = await tx.conversation.findUniqueOrThrow({ where: { id: conversationId } });
    const piece = await tx.product.findFirst({ where: { ...available, id: productId, businessId }, select: { id: true, priceCents: true } });
    if (!piece) throw new MessagingConflict("La pieza ya no está disponible.");
    const prior = await tx.inquiry.findFirst({ where: { businessId, conversationId, opportunity: { productId } }, select: { opportunityId: true } });
    if (prior) return prior.opportunityId;
    const id = await attach(tx, conversation, piece, { requestKey: `vinculo:${conversationId}:${productId}`,
      actorId: user.id, owner: user.name, note: "Consulta vinculada desde Mensajes", at: conversation.lastInboundAt ?? new Date() });
    if (!id) throw new MessagingConflict("El canal no compartió su teléfono. Registra la consulta en Clientes.");
    return id;
  });
}
