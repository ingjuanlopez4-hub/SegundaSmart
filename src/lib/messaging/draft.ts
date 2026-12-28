import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { linkedCustomer, MessagingConflict } from ".";
import { bestMatches, composeReply, maxOptions, readTopics, searchWords, type Piece, type Topic } from "./assistant";
import { mentionedPieces } from "./inquiry";
import { profileSelect } from "../business-profile";
import { closed } from "../crm-input";
import { db } from "../db";
import { categoryKey } from "../interests";
import { publicProductPath } from "../product-reference";

const facts = z.array(z.object({ id: z.string(), priceCents: z.number(), available: z.boolean(),
  /** La respuesta trata de esta pieza. Las opciones y alternativas solo se mencionan. */
  chosen: z.boolean() }));
export const readFacts = (value: string) => facts.parse(JSON.parse(value));
// Únicamente campos publicables: el costo nunca llega a la redacción.
const fields = { id: true, name: true, reference: true, category: true, condition: true, defects: true, description: true, priceCents: true, status: true, reservation: { select: { productId: true } } } as const;
type Row = Prisma.ProductGetPayload<{ select: typeof fields }>;
const toPiece = ({ id, name, reference, category, condition, defects, priceCents, status, reservation }: Row): Piece =>
  ({ id, name, reference, category, condition, defects, priceCents, available: status === "AVAILABLE" && !reservation });
const unanswered = 5;

export type Reading = { topics: Topic[]; words: string[]; source: "reglas" | "ia" };
export const readWithRules = async (text: string): Promise<Reading> => ({ topics: readTopics(text), words: searchWords(text), source: "reglas" });

/** Propone una respuesta a los últimos mensajes sin contestar. No envía ni cambia el inventario. */
export async function draftReply(businessId: string, conversationId: string, absolute: (path: string) => string,
  read: (text: string) => Promise<Reading> = readWithRules) {
  const conversation = await db.conversation.findFirst({ where: { businessId, id: conversationId }, include: {
    // Por recepción: WhatsApp fecha en segundos enteros y puede avisar tarde.
    messages: { orderBy: [{ createdAt: "desc" }, { sentAt: "desc" }], take: unanswered, select: { id: true, body: true, direction: true } },
    inquiries: { orderBy: { createdAt: "desc" }, select: { opportunity: { select: { status: true, productId: true } } } },
  } });
  if (!conversation) throw new MessagingConflict("Conversación no disponible.");
  const answered = conversation.messages.findIndex(message => message.direction === "saliente");
  const waiting = answered < 0 ? conversation.messages : conversation.messages.slice(0, answered);
  if (!waiting.length) throw new MessagingConflict("No hay mensajes por responder.");
  const text = waiting.map(message => message.body ?? "").reverse().join("\n").trim();
  if (!text) throw new MessagingConflict("El mensaje no tiene texto. Ábrelo y responde a mano.");

  const [{ slug, profile }, customer, mentioned, reading] = await Promise.all([
    db.business.findUniqueOrThrow({ where: { id: businessId }, select: { slug: true, profile: { select: profileSelect } } }),
    linkedCustomer(db, conversation), mentionedPieces(db, businessId, text), read(text),
  ]);
  const where = { businessId, status: "AVAILABLE", reservation: null } as const;
  const stock = await db.product.findMany({ where, select: fields, orderBy: { createdAt: "desc" }, take: 500 });
  const byId = (ids: string[]) => db.product.findMany({ where: { businessId, id: { in: ids } }, select: fields });

  // Primero lo que nombró, luego lo que describe y al final la pieza de la que ya se hablaba.
  let rows = await byId(mentioned.map(piece => piece.id));
  let chosen = rows.length > 0;
  if (!rows.length) {
    rows = bestMatches(reading.words, stock).slice(0, maxOptions);
    chosen = rows.length === 1;
  }
  if (!rows.length) {
    const open = conversation.inquiries.find(({ opportunity }) => !closed(opportunity.status));
    if (open && reading.topics.length) rows = await byId([open.opportunity.productId]);
    chosen = rows.length > 0;
  }
  const pieces = rows.map(toPiece);
  const gone = chosen ? pieces.filter(piece => !piece.available) : [];
  const alternatives = gone.length ? stock.filter(row => !pieces.some(piece => piece.id === row.id)
    && gone.some(piece => categoryKey(piece.category) === categoryKey(row.category))).slice(0, 2).map(toPiece) : [];

  const { body, notices, used } = composeReply({ name: customer?.name ?? conversation.name, topics: reading.topics, pieces, chosen, alternatives, profile,
    link: piece => absolute(publicProductPath(slug, piece.id)) });
  const data = { businessId, conversationId, messageId: waiting[0].id, source: reading.source, body,
    facts: JSON.stringify(used.map(({ id, priceCents, available }) => ({ id, priceCents, available, chosen: chosen && pieces.some(piece => piece.id === id) }))) };
  // Pedir otra vez lo mismo reutiliza el borrador todavía sin enviar.
  const draft = await db.replyDraft.findFirst({ where: { ...data, sentMessageId: null }, select: { id: true } })
    ?? await db.replyDraft.create({ data, select: { id: true } });
  return { id: draft.id, body, notices, source: reading.source };
}

/** Dentro de la transacción del envío: lo afirmado debe seguir siendo cierto. */
export async function claimDraft(tx: Prisma.TransactionClient, { businessId, conversationId, draftId, messageId, body }: {
  businessId: string; conversationId: string; draftId: string; messageId: string; body: string }) {
  const draft = await tx.replyDraft.findFirst({ where: { id: draftId, businessId, conversationId, sentMessageId: null } });
  if (!draft) throw new MessagingConflict("El borrador ya no está disponible. Pide otra sugerencia.");
  const claimed = readFacts(draft.facts);
  const current = await tx.product.findMany({ where: { businessId, id: { in: claimed.map(fact => fact.id) } }, select: fields });
  const same = claimed.every(fact => {
    const row = current.find(product => product.id === fact.id);
    return row && toPiece(row).available === fact.available && (!fact.available || row.priceCents === fact.priceCents);
  });
  if (!same) throw new MessagingConflict("Cambió el precio o la disponibilidad de una pieza. Pide otra sugerencia antes de enviar.");
  await tx.replyDraft.update({ where: { id: draftId }, data: { sentMessageId: messageId, edited: draft.body !== body } });
  return claimed.filter(fact => fact.chosen && fact.available);
}
