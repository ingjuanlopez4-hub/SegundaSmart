import { Prisma } from "@prisma/client";
import { db } from "../db";
import { linkedCustomer, MessagingConflict } from ".";
import { mentionedPieces, contactName, openOpportunity } from "./capture";
import { buildDraft, matchPieces, type Draft, type DraftPiece } from "./draft";

const select = { id: true, name: true, reference: true, category: true, condition: true, defects: true, description: true,
  priceCents: true, status: true, reservation: { select: { productId: true } } } as const;
type Row = Prisma.ProductGetPayload<{ select: typeof select }>;
const toPiece = ({ status, reservation, ...piece }: Row): DraftPiece => ({ ...piece, available: status === "AVAILABLE" && !reservation });
/** Los mensajes seguidos del cliente se contestan juntos. */
const maxRun = 5;
const maxInventory = 500;

/** Consulta de la conversación: borrador pendiente, piezas de interés y piezas sugeridas para registrar. */
export async function getAssistance(businessId: string, conversationId: string) {
  const conversation = await db.conversation.findFirst({ where: { businessId, id: conversationId },
    include: { messages: { orderBy: [{ sentAt: "desc" }, { createdAt: "desc" }], take: maxRun, select: { direction: true, body: true } } } });
  if (!conversation) return null;
  const until = conversation.messages.findIndex(m => m.direction === "saliente");
  const run = conversation.messages.slice(0, until < 0 ? maxRun : until);
  const text = run.map(m => m.body ?? "").reverse().join("\n").trim();
  const customer = await linkedCustomer(db, conversation);
  const [profile, stock, mentioned, opportunities] = await Promise.all([
    db.businessProfile.findUnique({ where: { businessId }, select: { hours: true, location: true, delivery: true, payments: true, layaway: true } }),
    db.product.findMany({ where: { businessId, status: "AVAILABLE", reservation: null }, orderBy: { createdAt: "desc" }, take: maxInventory, select }),
    mentionedPieces(db, businessId, text),
    customer ? db.opportunity.findMany({ where: { businessId, customerId: customer.id, status: { notIn: ["Perdida", "Cancelada", "Ganada"] } },
      orderBy: { updatedAt: "desc" }, take: 5, select: { id: true, status: true, product: { select } } }) : [],
  ]);
  const inventory = stock.map(toPiece);
  const named = mentioned.length ? await db.product.findMany({ where: { businessId, id: { in: mentioned.map(p => p.id) } }, select }) : [];
  const draft: Draft | null = run.length ? buildDraft({ text, inventory, profile,
    mentioned: named.map(toPiece), open: opportunities.map(o => toPiece(o.product)) }) : null;
  const known = new Set(opportunities.map(o => o.product.id));
  const suggested = new Set(matchPieces(text, inventory).map(p => p.id));
  const brief = ({ id, name, reference, priceCents, available }: DraftPiece) => ({ id, name, reference, priceCents, available });
  return { draft, canRegister: Boolean(customer || conversation.phone),
    consented: customer ? (await db.customerConsent.findFirst({ where: { businessId, customerId: customer.id, purpose: "Seguimiento" },
      orderBy: { id: "desc" }, select: { granted: true } }))?.granted === true : false,
    opportunities: opportunities.map(o => ({ id: o.id, status: o.status, piece: brief(toPiece(o.product)) })),
    // Primero las que coinciden con el mensaje.
    pieces: inventory.filter(p => !known.has(p.id)).sort((x, y) => Number(suggested.has(y.id)) - Number(suggested.has(x.id))).map(brief) };
}

/** El vendedor indica por cuál pieza pregunta. Repetirlo devuelve la misma oportunidad. */
export async function registerInquiry(user: { id: string; businessId: string; name: string },
  { conversationId, productId, requestKey }: { conversationId: string; productId: string; requestKey: string }) {
  const { businessId } = user;
  return db.$transaction(async tx => {
    // Escribir primero toma el bloqueo de SQLite.
    const { count } = await tx.conversation.updateMany({ where: { businessId, id: conversationId }, data: { id: conversationId } });
    if (!count) throw new MessagingConflict("Conversación no disponible.");
    const conversation = await tx.conversation.findUniqueOrThrow({ where: { id: conversationId } });
    const piece = await tx.product.findFirst({ where: { businessId, id: productId, status: "AVAILABLE", reservation: null }, select: { priceCents: true } });
    if (!piece) throw new MessagingConflict("La pieza ya no está disponible.");
    const { phone, lastInboundAt } = conversation;
    const customer = await linkedCustomer(tx, conversation) ?? (phone ? await tx.customer.create({ data: {
      businessId, phone, name: contactName(conversation.name, phone), lastContactAt: lastInboundAt ?? undefined } }) : null);
    if (!customer) throw new MessagingConflict("El canal no compartió su teléfono. Registra la consulta en Clientes.");
    await tx.conversation.update({ where: { id: conversationId }, data: { customerId: customer.id } });
    return openOpportunity(tx, { businessId, customerId: customer.id, productId, priceCents: piece.priceCents, origin: "WhatsApp",
      owner: user.name, actorId: user.id, requestKey, note: "Consulta registrada desde Mensajes" });
  });
}
