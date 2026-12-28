import { timingSafeEqual, createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "../db";
import { requireConsent, CrmConflict } from "../crm";
import { closed } from "../crm-input";
import { linkedCustomer, messagingAdapter, MessagingConflict, replyBlock, sendReply, serviceWindowMs, type Provider } from ".";
import type { MessagingAdapter } from "./adapter";

const hourMs = 60 * 60 * 1000;
const batch = 20;
/** Un envío que quedó a medias más tiempo que esto ya no está en curso. */
const settledMs = 2 * 60 * 1000;
type AdapterFor = (provider: Provider) => MessagingAdapter;

const secret = () => process.env.CRON_SECRET?.trim() ?? "";
/** Sin un proceso que lo despache, un seguimiento programado nunca saldría. */
export const schedulerReady = () => secret().length >= 20;
export function validScheduler(header: string | null) {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return schedulerReady() && timingSafeEqual(digest(header ?? ""), digest("Bearer " + secret()));
}

/** Condiciones que deben cumplirse al aprobar y otra vez al enviar. */
async function checkOpportunity(tx: Prisma.TransactionClient, businessId: string, opportunityId: string, customerId: string | undefined) {
  const opportunity = await tx.opportunity.findFirst({ where: { businessId, id: opportunityId, customerId: customerId ?? "" },
    select: { status: true, customerId: true, product: { select: { status: true, priceCents: true, reservation: { select: { productId: true } } } } } });
  if (!opportunity || closed(opportunity.status)) throw new MessagingConflict("La consulta ya está cerrada.");
  const { product } = opportunity;
  if (product.status !== "AVAILABLE" || product.reservation) throw new MessagingConflict("La pieza ya no está disponible.");
  await requireConsent(tx, businessId, opportunity.customerId, "Seguimiento").catch(error => {
    throw error instanceof CrmConflict ? new MessagingConflict("Falta el permiso de seguimiento del cliente.") : error;
  });
  return product.priceCents;
}

/** Una persona aprueba el texto. Saldrá una sola vez si el cliente no contesta antes. */
export async function scheduleFollowUp(user: { id: string; businessId: string; name: string },
  input: { conversationId: string; opportunityId: string; requestKey: string; hours: number; body: string }, adapterFor: AdapterFor = messagingAdapter) {
  const { businessId, id: actorId, name: owner } = user;
  const { conversationId, opportunityId, requestKey: id, hours, body } = input;
  return db.$transaction(async tx => {
    await tx.conversation.updateMany({ where: { businessId, id: conversationId }, data: { id: conversationId } });
    const prior = await tx.scheduledMessage.findUnique({ where: { id } });
    if (prior) {
      if (prior.businessId !== businessId || prior.conversationId !== conversationId || prior.opportunityId !== opportunityId || prior.body !== body)
        throw new MessagingConflict("La solicitud ya se usó con otros datos.");
      return prior;
    }
    const conversation = await tx.conversation.findFirst({ where: { businessId, id: conversationId }, include: { channel: true } });
    if (!conversation?.lastInboundAt) throw new MessagingConflict("Conversación no disponible.");
    const blocked = await replyBlock(tx, conversation, adapterFor);
    if (blocked) throw new MessagingConflict(blocked);
    const priceCents = await checkOpportunity(tx, businessId, opportunityId, (await linkedCustomer(tx, conversation))?.id);
    const dueAt = new Date(Date.now() + hours * hourMs);
    if (dueAt.getTime() >= conversation.lastInboundAt.getTime() + serviceWindowMs)
      throw new MessagingConflict("Ese plazo pasa de las 24 horas desde su último mensaje. Elige uno menor.");
    if (await tx.scheduledMessage.count({ where: { businessId, conversationId, status: "programado" } }))
      throw new MessagingConflict("Ya hay un seguimiento programado en esta conversación.");
    return tx.scheduledMessage.create({ data: { id, businessId, channelId: conversation.channelId, conversationId, opportunityId,
      body, priceCents, anchorAt: conversation.lastInboundAt, dueAt, actorId, owner } });
  });
}

export async function cancelScheduled(businessId: string, id: string) {
  await db.$transaction(async tx => {
    const { count } = await tx.scheduledMessage.updateMany({ where: { businessId, id, status: "programado" },
      data: { status: "cancelado", reason: "Cancelado por la tienda." } });
    // Si el envío ya empezó se deshace la cancelación: el mensaje pudo llegar.
    const sent = await tx.message.count({ where: { businessId, requestKey: id } });
    if (sent || (!count && !await tx.scheduledMessage.count({ where: { businessId, id, status: "cancelado" } })))
      throw new MessagingConflict("El seguimiento ya no se puede cancelar. Actualiza los mensajes.");
  });
}

/**
 * Despacha los vencidos. Varios procesos pueden correr a la vez: la clave del
 * envío es la del seguimiento y el registro previo impide un segundo mensaje.
 * Con los envíos apagados quedan en pausa y caducan con la ventana de 24 horas.
 */
export async function dispatchScheduled({ now = Date.now(), adapterFor = messagingAdapter, startBefore = Infinity }:
  { now?: number; adapterFor?: AdapterFor; startBefore?: number } = {}) {
  const paused = await db.scheduledMessage.findMany({ where: { status: "programado", anchorAt: { lte: new Date(now - serviceWindowMs) },
    conversation: { channel: { sendingEnabled: false } } }, take: 200, select: { id: true } });
  const started = await db.message.findMany({ where: { requestKey: { in: paused.map(t => t.id) } }, select: { requestKey: true } });
  const expired = await db.scheduledMessage.updateMany({ where: { status: "programado",
    id: { in: paused.map(t => t.id).filter(id => !started.some(m => m.requestKey === id)) } },
    data: { status: "cancelado", reason: "Pasaron 24 horas con los envíos desactivados." } });
  const due = await db.scheduledMessage.findMany({ where: { status: "programado", dueAt: { lte: new Date(now) },
    conversation: { channel: { sendingEnabled: true } } }, orderBy: [{ dueAt: "asc" }, { id: "asc" }], take: batch });
  const result = { enviados: 0, cancelados: expired.count, fallidos: 0, pendientes: 0 };
  for (const task of due) {
    if (performance.now() >= startBefore) { result.pendientes += 1; continue; }
    const { id, businessId, conversationId, opportunityId } = task;
    const finish = (status: string, reason: string | null = null) =>
      db.scheduledMessage.updateMany({ where: { id, status: "programado" }, data: { status, reason } });
    try {
      const message = await sendReply({ id: task.actorId, businessId }, { conversationId, requestKey: id, body: task.body }, adapterFor, {
        origin: "seguimiento", opportunityId,
        guard: async (tx, conversation) => {
          const current = await tx.scheduledMessage.findUnique({ where: { id }, select: { status: true } });
          if (current?.status !== "programado") throw new MessagingConflict("El seguimiento se canceló.");
          if (conversation.lastInboundAt!.getTime() > task.anchorAt.getTime()) throw new MessagingConflict("El cliente ya contestó.");
          if (await tx.message.count({ where: { businessId, conversationId, direction: "saliente", createdAt: { gt: task.createdAt } } }))
            throw new MessagingConflict("La tienda ya escribió después de programarlo.");
          if (await checkOpportunity(tx, businessId, opportunityId, (await linkedCustomer(tx, conversation))?.id) !== task.priceCents)
            throw new MessagingConflict("El precio cambió.");
        },
      });
      if (message.status === "aceptado") result.enviados += (await finish("enviado")).count;
      else if (message.status === "rechazado") result.fallidos += (await finish("fallido", message.reason ?? "El canal rechazó el mensaje.")).count;
      // Otro proceso puede estar enviando. Solo se cierra si quedó a medias.
      else if (message.status === "incierto" || Date.now() - message.createdAt.getTime() > settledMs)
        result.fallidos += (await finish("incierto", "Sin confirmar. Revisa el canal antes de repetirlo.")).count;
      else result.pendientes += 1;
    } catch (error) {
      if (error instanceof MessagingConflict) result.cancelados += (await finish("cancelado", error.message)).count;
      else {
        // Un fallo de la base se reintenta en la siguiente vuelta sin duplicar el envío.
        console.error("No se despachó un seguimiento", error instanceof Error ? error.name : "Error");
        result.pendientes += 1;
      }
    }
  }
  return result;
}

export function listScheduled(businessId: string, conversationId: string) {
  return db.scheduledMessage.findMany({ where: { businessId, conversationId }, orderBy: { createdAt: "desc" }, take: 3,
    select: { id: true, body: true, dueAt: true, status: true, reason: true, owner: true } });
}
