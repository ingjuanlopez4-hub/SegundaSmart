import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import type { z } from "zod";
import { db } from "./db";
import { categoryKey } from "./interests";
import { pesosToCents } from "./money";
import { closed, maxFollowUpDays, maxInterests, type purposes, type crmInput } from "./crm-input";
import { stopFollowUps } from "./follow-ups";
import { dayKey, formatDay } from "./report-day";

export class CrmConflict extends Error {}

type Purpose = typeof purposes[number];

async function latestConsent(tx: Prisma.TransactionClient, businessId: string, customerId: string, purpose: Purpose) {
  return tx.customerConsent.findFirst({
    where: { businessId, customerId, purpose }, orderBy: { id: "desc" },
    select: { id: true, granted: true },
  });
}

// Consultar de nuevo dentro de la transacción que programe o despache un seguimiento.
export async function requireConsent(tx: Prisma.TransactionClient, businessId: string, customerId: string, purpose: Purpose) {
  if (!(await latestConsent(tx, businessId, customerId, purpose))?.granted)
    throw new CrmConflict("Falta autorización vigente para este propósito.");
}

type CrmInput = z.output<typeof crmInput>;
type InterestInput = Extract<CrmInput, { action: "interest" | "removeInterest" }>;

/** La clave por categoría hace que repetir un guardado o un retiro deje el mismo resultado. */
export async function changeInterest(user: { businessId: string; name: string }, input: InterestInput) {
  const { businessId, name: owner } = user;
  const { customerId, category } = input;
  const key = { businessId, customerId, categoryKey: categoryKey(category) };
  return db.$transaction(async tx => {
    if (!await tx.customer.count({ where: { businessId, id: customerId } })) throw new CrmConflict("Cliente no disponible.");
    if (input.action === "removeInterest") await tx.customerInterest.deleteMany({ where: key });
    else {
      const data = { category, owner, detail: input.detail || null, maxCents: input.budget ? pesosToCents(input.budget) : null };
      await tx.customerInterest.upsert({ where: { businessId_customerId_categoryKey: key }, create: { ...key, ...data }, update: data });
      if (await tx.customerInterest.count({ where: { businessId, customerId } }) > maxInterests)
        throw new CrmConflict(`Guarda hasta ${maxInterests} preferencias por cliente. Quita una para agregar otra.`);
    }
    return customerId;
  });
}

export async function recordContact(user: {id: string; businessId: string; name: string}, input: Exclude<CrmInput, InterestInput>) {
  const { businessId, name: owner, id: actorId } = user;
  const { requestKey } = input;
  const fingerprint = createHash("sha256").update(JSON.stringify([actorId, input])).digest("hex");
  return db.$transaction(async tx => {
    const prior = await tx.contactEvent.findUnique({ where: { businessId_requestKey: { businessId, requestKey } } });
    const decision = await tx.customerConsent.findUnique({ where: { businessId_requestKey: { businessId, requestKey } } });
    if (input.action === "consent") {
      const { customerId, purpose, source, granted, previousId } = input;
      if (prior || (decision && (decision.actorId !== actorId || decision.customerId !== customerId ||
          decision.purpose !== purpose || decision.source !== source || decision.granted !== granted ||
          decision.previousId !== previousId))) throw new CrmConflict("La solicitud ya se usó con otros datos.");
      if (decision) return customerId;
      const customer = await tx.customer.findFirst({ where: { businessId, id: customerId }, select: { id: true } });
      if (!customer) throw new CrmConflict("Cliente no disponible.");
      const last = await latestConsent(tx, businessId, customerId, purpose);
      if ((last?.id ?? null) !== previousId || last?.granted === granted)
        throw new CrmConflict("El permiso cambió. Actualiza la página.");
      await tx.customerConsent.create({ data: {
        businessId, customerId, purpose, source, granted, previousId, actorId, owner, requestKey,
      } });
      // Una primera autorización tampoco reactiva pendientes previos a la migración.
      if (purpose === "Seguimiento" && (!granted || !last))
        await stopFollowUps(tx, businessId, { customerId });
      return customerId;
    }
    if (decision) throw new CrmConflict("La solicitud ya se usó con otros datos.");
    if (prior) {
      if (prior.fingerprint !== fingerprint) throw new CrmConflict("La solicitud ya se usó con otros datos.");
      return prior.opportunityId;
    }
    const now = new Date();
    let opportunity;
    let note = input.action === "link" ? "Compra vinculada por el responsable" :
      input.action === "linkReservation" ? "Apartado vinculado por el responsable" : input.note;
    if (input.action === "create") {
      const { phone, name, productId, origin } = input;
      const piece = await tx.product.findFirst({ where: { businessId, id: productId, status: "AVAILABLE", reservation: null }, select: { priceCents: true } });
      if (!piece) throw new CrmConflict("La pieza ya no está disponible.");
      const customer = await tx.customer.upsert({
        where: { businessId_phone: { businessId, phone } },
        create: { businessId, name, phone }, update: { lastContactAt: now },
      });
      if (customer.name.toLowerCase() !== name.toLowerCase()) throw new CrmConflict("Este teléfono ya tiene otro nombre. Revisa el contacto.");
      const pair = { businessId, customerId: customer.id, productId };
      opportunity = await tx.opportunity.upsert({
        where: { businessId_customerId_productId: pair },
        create: { ...pair, owner, origin, amountCents: piece.priceCents, status: "Nueva", nextAction: note },
        update: { owner, nextAction: note },
      });
      if (closed(opportunity.status)) throw new CrmConflict("La oportunidad ya está cerrada.");
    } else {
      const current = await tx.opportunity.findFirst({
        where: { businessId, id: input.id },
        include: { product: { select: { status: true, reservation: { select: { version: true } }, sale: { select: { id: true, businessId: true } } } } },
      });
      if (!current || closed(current.status)) throw new CrmConflict("La oportunidad no está disponible.");
      const { product, id } = current;
      if (input.action === "linkReservation") {
        if (product.status !== "AVAILABLE" || product.reservation?.version !== input.version)
          throw new CrmConflict("El apartado cambió. Actualiza la página antes de vincular.");
        await tx.reservationLink.create({ data: { businessId, productId: current.productId, opportunityId: id } });
        opportunity = await tx.opportunity.update({ where: { id, businessId },
          data: { owner, nextAction: null, status: current.status === "Seguimiento pendiente" ? "Contactada" : current.status } });
      } else if (input.action === "link") {
        if (product.status !== "SOLD" || product.sale?.id !== input.saleId || product.sale.businessId !== businessId)
          throw new CrmConflict("La venta no corresponde a esta pieza.");
        opportunity = await tx.opportunity.update({ where: { id, businessId },
          data: { saleId: input.saleId, status: "Ganada", nextAction: null, owner } });
      } else {
        if (product.status !== "AVAILABLE" || product.reservation || input.version !== current.updatedAt.toISOString())
          throw new CrmConflict("La pieza o la oportunidad cambió. Actualiza la página.");
        const { dueOn } = input;
        if (dueOn) {
          await requireConsent(tx, businessId, current.customerId, "Seguimiento");
          if (dueOn < dayKey(now) || dueOn > dayKey(now, maxFollowUpDays))
            throw new CrmConflict("Elige una fecha entre hoy y los próximos 12 meses.");
        }
        opportunity = await tx.opportunity.update({ where: { id, businessId },
          data: { owner, status: input.status, nextAction: closed(input.status) ? null : note,
            lossReason: closed(input.status) ? note : null } });
        const key = { businessId, opportunityId: id };
        if (dueOn) {
          await tx.followUp.upsert({ where: { businessId_opportunityId: key }, create: { ...key, dueOn }, update: { dueOn } });
          // La fila vigente se borra al atender. El historial conserva la fecha acordada.
          note += " · Para el " + formatDay(dueOn);
        } else await tx.followUp.deleteMany({ where: key });
        await tx.customer.update({ where: { id: current.customerId, businessId }, data: { lastContactAt: now } });
      }
    }
    await tx.contactEvent.create({ data: { businessId, requestKey, fingerprint, opportunityId: opportunity.id,
      actorId, owner, note, status: input.action === "linkReservation" ? "Apartado vinculado" : opportunity.status } });
    return opportunity.id;
  });
}

export function listOpportunities(businessId: string, scope: { customerId: string } | { id: string } | { sameProductAs: string } | undefined = undefined) {
  const filter = scope && "sameProductAs" in scope
    ? { product: { opportunities: { some: { businessId, id: scope.sameProductAs } } } } : scope;
  return db.opportunity.findMany({
    where: { ...filter, businessId }, orderBy: { updatedAt: "desc" },
    include: {
      followUp: { select: { dueOn: true } },
      customer: { select: { phone: true, name: true,
        interests: { where: { businessId }, orderBy: { categoryKey: "asc" },
          select: { categoryKey: true, category: true, detail: true, maxCents: true } },
        consents: { where: { businessId }, orderBy: { id: "desc" },
          select: { id: true, purpose: true, granted: true, source: true, owner: true, createdAt: true } } } },
      product: { select: { name: true, reference: true, status: true, reservation: {
        select: { version: true, holder: true, link: { select: { opportunityId: true } } } },
        sale: { select: { id: true, amountCents: true, opportunity: { select: { id: true } } } } } },
      events: { where: { businessId }, orderBy: { createdAt: Prisma.SortOrder.desc },
        select: { createdAt: true, owner: true, note: true, status: true, requestKey: true } },
    },
  });
}
