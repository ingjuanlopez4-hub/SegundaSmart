import type { Prisma } from "@prisma/client";
import { closed } from "../crm-input";
import { getProductIdFromPublicUrl, normalizeProductReference } from "../product-reference";

type Tx = Prisma.TransactionClient;
const maxPieces = 5;

/** Referencias y enlaces del catálogo escritos en el mensaje. El texto es un dato, nunca una instrucción. */
export function mentions(body: string | null, slug: string) {
  const text = body ?? "";
  const ids = [...text.matchAll(/\/catalogo\/[^/\s]+\/productos\/[a-z0-9]+/gi)].map(([path]) => getProductIdFromPublicUrl(path, slug));
  const references = [...text.matchAll(/\bPZ-?[A-Z0-9]{4,40}\b/gi)].map(([value]) => normalizeProductReference(value));
  return { ids: [...new Set(ids.filter(id => id !== null))].slice(0, maxPieces), references: [...new Set(references)].slice(0, maxPieces) };
}

/** Piezas propias mencionadas sin ambigüedad, disponibles o no. */
export async function mentionedPieces(tx: Tx, businessId: string, body: string | null) {
  if (!body || !/\bPZ|\/catalogo\//i.test(body)) return [];
  const { slug } = await tx.business.findUniqueOrThrow({ where: { id: businessId }, select: { slug: true } });
  const { ids, references } = mentions(body, slug);
  if (!ids.length && !references.length) return [];
  return tx.product.findMany({ where: { businessId, OR: [{ id: { in: ids } }, { reference: { in: references } }] },
    take: maxPieces, orderBy: { id: "asc" },
    select: { id: true, name: true, reference: true, priceCents: true, status: true, reservation: { select: { productId: true } } } });
}

type Source = { businessId: string; customerId: string; productId: string; priceCents: number; origin: string;
  owner: string; actorId: string; requestKey: string; note: string };

/**
 * Abre la oportunidad de una pieza o devuelve la vigente. Si el cliente vuelve a
 * preguntar por una pieza disponible, la consulta perdida se retoma.
 */
export async function openOpportunity(tx: Tx, { priceCents, origin, owner, actorId, requestKey, note, ...pair }: Source) {
  const { businessId } = pair;
  const current = await tx.opportunity.findUnique({ where: { businessId_customerId_productId: pair } });
  if (current && !closed(current.status)) return current.id;
  const nextAction = "Responder consulta";
  const opportunity = current
    ? await tx.opportunity.update({ where: { id: current.id, businessId }, data: { status: "Nueva", nextAction, lossReason: null } })
    : await tx.opportunity.create({ data: { ...pair, owner, origin, amountCents: priceCents, status: "Nueva", nextAction } });
  await tx.contactEvent.create({ data: { businessId, requestKey, fingerprint: requestKey, opportunityId: opportunity.id,
    actorId, owner, note, status: "Nueva" } });
  return opportunity.id;
}

/** Nombre visible para la ficha nueva. Sin nombre útil se usa el teléfono. */
export function contactName(name: string | null, phone: string) {
  const clean = (name ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
  return clean.length >= 2 ? clean : phone;
}

/**
 * Registra al cliente y su interés cuando el mensaje identifica una pieza disponible.
 * Sin pieza o sin teléfono no crea nada. Nunca concede permisos de contacto.
 */
export async function captureInquiry(tx: Tx, input: { businessId: string; conversationId: string; messageId: string;
  customerId: string | null; phone: string | null; name: string | null; body: string | null; sentAt: Date }) {
  const { businessId, conversationId, messageId, phone, sentAt } = input;
  if (!input.customerId && !phone) return;
  const pieces = (await mentionedPieces(tx, businessId, input.body)).filter(p => p.status === "AVAILABLE" && !p.reservation);
  if (!pieces.length) return;
  let customer = input.customerId
    ? await tx.customer.findFirst({ where: { businessId, id: input.customerId }, select: { id: true, phone: true } }) : null;
  if (customer && phone && customer.phone !== phone
    && await tx.customer.count({ where: { businessId, phone } })) return; // Dos fichas en conflicto: decide una persona.
  customer ??= phone ? await tx.customer.upsert({ where: { businessId_phone: { businessId, phone } },
    create: { businessId, phone, name: contactName(input.name, phone), lastContactAt: sentAt }, update: {}, select: { id: true, phone: true } }) : null;
  if (!customer) return;
  const customerId = customer.id;
  await tx.customer.updateMany({ where: { businessId, id: customerId, lastContactAt: { lt: sentAt } }, data: { lastContactAt: sentAt } });
  await tx.conversation.update({ where: { id: conversationId, businessId }, data: { customerId } });
  for (const { id: productId, priceCents } of pieces)
    await openOpportunity(tx, { businessId, customerId, productId, priceCents, origin: "WhatsApp", owner: "Captura automática",
      actorId: "sistema", requestKey: `mensaje:${messageId}:${productId}`, note: "Preguntó por la pieza en WhatsApp" });
}
