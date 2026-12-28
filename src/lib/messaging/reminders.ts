import type { Prisma } from "@prisma/client";
import { messagingAdapter, MessagingConflict, sendReply, serviceWindowMs } from ".";
import { greeting } from "./assistant";
import { db } from "../db";
import { formatMoney } from "../money";
import { publicProductPath } from "../product-reference";
import { dayKey, midnight, parts } from "../report-day";

type Tx = Prisma.TransactionClient;
const hour = 3_600_000;
type Schedule = { opensAt: number; closesAt: number; waitHours: number };
export const defaultSchedule: Schedule = { opensAt: 9, closesAt: 20, waitHours: 20 };
const staleMs = 5 * 60_000;
const maxAttempts = 3;
/** Secreto del programador. Uno corto equivale a no tenerlo. */
export function runnerSecret() {
  const secret = process.env.CRON_SECRET?.trim() ?? "";
  return secret.length >= 16 ? secret : null;
}
/** Solo este motivo permite programar otra vez. Una cancelación del vendedor es definitiva. */
export const moved = "La conversación continuó después de programarlo.";
export const stoppedBySeller = "Lo cancelaste.";
const paused = "Los recordatorios automáticos están apagados.";

const localHour = (date: Date) => Number(parts(date).hour);
/** Horario de contacto en Hermosillo. */
const awake = (date: Date, { opensAt, closesAt }: Schedule) => localHour(date) >= opensAt && localHour(date) < closesAt;

/** Tras la espera, dentro del horario, al menos 3 horas después de responder y antes de que cierre la ventana de WhatsApp. */
export function reminderTime(inboundAt: Date, now: Date, schedule: Schedule = defaultSchedule) {
  const due = new Date(inboundAt.getTime() + schedule.waitHours * hour);
  const at = (days: number, clock: number) => new Date(midnight(Date.parse(dayKey(due, days))) + clock * hour);
  // De noche se prefiere el cierre anterior y, si ya no alcanza, la apertura siguiente.
  const early = localHour(due) < schedule.opensAt;
  const options = awake(due, schedule) ? [due] : [at(early ? -1 : 0, schedule.closesAt - 1), at(early ? 0 : 1, schedule.opensAt)];
  return options.find(option => option.getTime() - now.getTime() >= 3 * hour && option.getTime() - inboundAt.getTime() <= 23 * hour) ?? null;
}

const granted = async (tx: Tx, businessId: string, customerId: string) =>
  (await tx.customerConsent.findFirst({ where: { businessId, customerId, purpose: "Seguimiento" }, orderBy: { id: "desc" }, select: { granted: true } }))?.granted === true;

/** Después de responder una sugerencia. Un recordatorio como máximo por pieza y conversación. */
export async function planReminder(tx: Tx, { businessId, conversationId, opportunityId }: { businessId: string; conversationId: string; opportunityId: string }) {
  const automation = await tx.automation.findUnique({ where: { businessId } });
  if (!automation?.reminders) return;
  const [conversation, opportunity] = await Promise.all([
    tx.conversation.findFirstOrThrow({ where: { businessId, id: conversationId }, select: { lastInboundAt: true } }),
    tx.opportunity.findFirstOrThrow({ where: { businessId, id: opportunityId }, select: { customerId: true } }),
  ]);
  const scheduledAt = new Date(), inboundAt = conversation.lastInboundAt;
  const dueAt = inboundAt && reminderTime(inboundAt, scheduledAt, automation);
  if (!dueAt || !(await granted(tx, businessId, opportunity.customerId))) return;
  const plan = { status: "programado", reason: null, dueAt, inboundAt, scheduledAt, attempts: 0 };
  const pair = { conversationId, opportunityId };
  if (!await tx.reminder.findUnique({ where: { conversationId_opportunityId: pair }, select: { id: true } }))
    await tx.reminder.create({ data: { id: crypto.randomUUID(), businessId, ...pair, ...plan } });
  else await tx.reminder.updateMany({ where: { businessId, ...pair, OR: [{ status: "programado" }, { status: "cancelado", reason: moved }] }, data: plan });
}

export async function setReminders(user: { id: string; name: string; businessId: string }, reminders: boolean, schedule?: Schedule) {
  const { businessId, id: actorId, name: owner } = user;
  await db.$transaction(async tx => {
    await tx.automation.upsert({ where: { businessId }, create: { businessId, reminders, ...schedule, actorId, owner }, update: { reminders, ...schedule, actorId, owner } });
    if (!reminders) await tx.reminder.updateMany({ where: { businessId, status: "programado" }, data: { status: "cancelado", reason: paused } });
  });
}

export async function cancelReminder(businessId: string, id: string) {
  const { count } = await db.reminder.updateMany({ where: { businessId, id, status: "programado" }, data: { status: "cancelado", reason: stoppedBySeller } });
  if (!count) throw new MessagingConflict("Este recordatorio ya no se puede cancelar. Actualiza la página.");
}

const details = { opportunity: { include: { customer: { select: { name: true } }, product: { select: { id: true, name: true, reference: true, priceCents: true } } } } } satisfies Prisma.ReminderInclude;

/** Se evalúa en la transacción que registra el envío: lo que cambió desde que se programó lo detiene. */
async function check(tx: Tx, id: string) {
  const reminder = await tx.reminder.findUniqueOrThrow({ where: { id }, include: {
    opportunity: { select: { status: true, customerId: true } }, conversation: { select: { lastInboundAt: true, customerId: true } } } });
  const { businessId, conversationId, conversation, opportunity } = reminder;
  if (!(await tx.automation.findUnique({ where: { businessId } }))?.reminders) throw new MessagingConflict(paused);
  const later = await tx.message.count({ where: { businessId, conversationId, direction: "saliente", status: { not: "rechazado" }, sentAt: { gt: reminder.scheduledAt } } });
  if (later || conversation.lastInboundAt?.getTime() !== reminder.inboundAt.getTime()) throw new MessagingConflict(moved);
  if (!["Contactada", "Interesada"].includes(opportunity.status)) throw new MessagingConflict("La oportunidad ya la atiende una persona o está cerrada.");
  if (conversation.customerId !== opportunity.customerId || !(await granted(tx, businessId, opportunity.customerId)))
    throw new MessagingConflict("El cliente no tiene permiso de seguimiento vigente.");
}

const outcome = (status: string) => ({ aceptado: "enviado", rechazado: "fallido" })[status] ?? "incierto";
const reasons: Record<string, string> = { fallido: "El canal lo rechazó.", incierto: "Pudo haber llegado. No se repetirá." };
const finish = (id: string, status: string, reason = reasons[status] ?? null) =>
  db.reminder.updateMany({ where: { id, status: "enviando" }, data: { status, reason } });

async function deliver(id: string, absolute: (path: string) => string, adapterFor: typeof messagingAdapter) {
  const { businessId, conversationId, opportunity, attempts } = await db.reminder.findUniqueOrThrow({ where: { id }, include: details });
  const { product, customer } = opportunity;
  const { slug } = await db.business.findUniqueOrThrow({ where: { id: businessId }, select: { slug: true } });
  try {
    const answers = await db.message.findFirst({ where: { businessId, conversationId, direction: "entrante" }, orderBy: { sentAt: "desc" }, select: { id: true } });
    if (!answers) throw new MessagingConflict(moved);
    const body = [greeting(customer.name), `${product.name} (${product.reference}) sigue disponible en ${formatMoney(product.priceCents)} MXN. ¿Todavía te interesa?`,
      absolute(publicProductPath(slug, product.id)), "Si no quieres más mensajes, responde BAJA."].join("\n");
    // El borrador guarda lo afirmado: el envío vuelve a comprobar precio y disponibilidad.
    const draft = await db.replyDraft.create({ data: { businessId, conversationId, messageId: answers.id, source: "reglas", body,
      facts: JSON.stringify([{ id: product.id, priceCents: product.priceCents, available: true, chosen: true }]) } });
    // El identificador es la clave de la solicitud: repetirla nunca envía dos veces.
    const sent = await sendReply({ id: "sistema", businessId, name: opportunity.owner }, { conversationId, requestKey: id, body, draftId: draft.id }, adapterFor, tx => check(tx, id));
    const status = outcome(sent.status);
    await finish(id, status);
    return status;
  } catch (error) {
    if (error instanceof MessagingConflict) {
      await finish(id, "cancelado", error.message);
      return "cancelado";
    }
    console.error("Falló un recordatorio", error instanceof Error ? error.name : "Error");
    // Si el envío alcanzó a registrarse, lo resuelve la siguiente vuelta sin reenviar.
    if (await db.message.count({ where: { businessId, requestKey: id } })) return "incierto";
    await (attempts >= maxAttempts ? finish(id, "fallido", "No se pudo preparar el mensaje.")
      : db.reminder.updateMany({ where: { id, status: "enviando" }, data: { status: "programado" } }));
    return "fallido";
  }
}

/** Resuelve lo que dejó un proceso interrumpido. */
async function recover(now: Date) {
  for (const { id, businessId } of await db.reminder.findMany({ where: { status: "enviando", claimedAt: { lt: new Date(now.getTime() - staleMs) } }, take: 50, select: { id: true, businessId: true } })) {
    const message = await db.message.findUnique({ where: { businessId_requestKey: { businessId, requestKey: id } }, select: { status: true } });
    await finish(id, message ? outcome(message.status) : "programado");
  }
}

/** Una vuelta de la cola. Varias pueden correr a la vez: cada recordatorio lo toma solo una. */
export async function runReminders(absolute: (path: string) => string, { now = new Date(), adapterFor = messagingAdapter, budgetMs = 40_000 } = {}) {
  const totals: Record<string, number> = { enviado: 0, cancelado: 0, fallido: 0, incierto: 0 };
  await recover(now);
  // Sin ventana ya no puede salir, aunque la vuelta caiga de noche.
  totals.cancelado += (await db.reminder.updateMany({ where: { status: "programado", inboundAt: { lte: new Date(now.getTime() - serviceWindowMs) } },
    data: { status: "cancelado", reason: "Pasaron 24 horas desde el último mensaje del cliente." } })).count;
  const started = Date.now();
  const due = await db.reminder.findMany({ where: { status: "programado", dueAt: { lte: now } }, orderBy: { dueAt: "asc" }, take: 100, select: { id: true, businessId: true } });
  const schedules = new Map((await db.automation.findMany({ where: { businessId: { in: due.map(r => r.businessId) } } })).map(row => [row.businessId, row]));
  for (const { id, businessId } of due) {
    if (Date.now() - started > budgetMs) break;
    // Fuera de horario espera a la siguiente vuelta.
    if (!awake(now, schedules.get(businessId) ?? defaultSchedule)) continue;
    const { count } = await db.reminder.updateMany({ where: { id, status: "programado" }, data: { status: "enviando", claimedAt: now, attempts: { increment: 1 } } });
    if (count) totals[await deliver(id, absolute, adapterFor)]++;
  }
  return totals;
}
