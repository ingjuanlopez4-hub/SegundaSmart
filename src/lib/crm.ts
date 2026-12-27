import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import type { z } from "zod";
import { db } from "./db";
import { closed, type crmInput } from "./crm-input";

export class CrmConflict extends Error {}

export async function recordContact(user: {id: string; businessId: string; name: string}, input: z.output<typeof crmInput>) {
  const { businessId, name: owner, id: actorId } = user;
  const { requestKey } = input;
  const fingerprint = createHash("sha256").update(JSON.stringify([actorId, input])).digest("hex");
  return db.$transaction(async tx => {
    const prior = await tx.contactEvent.findUnique({ where: { businessId_requestKey: { businessId, requestKey } } });
    if (prior) {
      if (prior.fingerprint !== fingerprint) throw new CrmConflict("La solicitud ya se usó con otros datos.");
      return prior.opportunityId;
    }
    const now = new Date();
    let opportunity;
    const note = input.action === "link" ? "Compra vinculada por el responsable" : input.note;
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
        include: { product: { select: { status: true, reservation: { select: { productId: true } }, sale: { select: { id: true, businessId: true } } } } },
      });
      if (!current || closed(current.status)) throw new CrmConflict("La oportunidad no está disponible.");
      const { product, id } = current;
      if (input.action === "link") {
        if (product.status !== "SOLD" || product.sale?.id !== input.saleId || product.sale.businessId !== businessId)
          throw new CrmConflict("La venta no corresponde a esta pieza.");
        opportunity = await tx.opportunity.update({ where: { id, businessId },
          data: { saleId: input.saleId, status: "Ganada", nextAction: null, owner } });
      } else {
        if (product.status !== "AVAILABLE" || product.reservation || input.version !== current.updatedAt.toISOString())
          throw new CrmConflict("La pieza o la oportunidad cambió. Actualiza la página.");
        opportunity = await tx.opportunity.update({ where: { id, businessId },
          data: { owner, status: input.status, nextAction: closed(input.status) ? null : note,
            lossReason: closed(input.status) ? note : null } });
        await tx.customer.update({ where: { id: current.customerId, businessId }, data: { lastContactAt: now } });
      }
    }
    await tx.contactEvent.create({ data: { businessId, requestKey, fingerprint, opportunityId: opportunity.id,
      actorId, owner, note, status: opportunity.status } });
    return opportunity.id;
  });
}

export function listOpportunities(businessId: string) {
  return db.opportunity.findMany({
    where: { businessId }, orderBy: { updatedAt: "desc" },
    include: {
      customer: { select: { phone: true, name: true } },
      product: { select: { name: true, reference: true, status: true, reservation: { select: { productId: true } },
        sale: { select: { id: true, amountCents: true, opportunity: { select: { id: true } } } } } },
      events: { where: { businessId }, orderBy: { createdAt: Prisma.SortOrder.desc },
        select: { createdAt: true, owner: true, note: true, status: true, requestKey: true } },
    },
  });
}
