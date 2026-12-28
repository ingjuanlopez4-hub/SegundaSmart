import type { Prisma } from "@prisma/client";

/** Retira los pendientes, sus fechas y los mensajes programados dentro de la transacción que los vuelve incompatibles. */
export async function stopFollowUps(tx: Prisma.TransactionClient, businessId: string,
  scope: { productId: string } | { customerId: string }) {
  await tx.followUp.deleteMany({ where: { businessId, opportunity: { businessId, ...scope } } });
  await tx.scheduledMessage.updateMany({ where: { businessId, status: "programado", opportunity: { businessId, ...scope } },
    data: { status: "cancelado", reason: "productId" in scope ? "La pieza se vendió o se apartó." : "Cambió el permiso del cliente." } });
  await tx.opportunity.updateMany({
    where: { ...scope, businessId, status: "Seguimiento pendiente" },
    data: { status: "Contactada", nextAction: null },
  });
}

/** Fechas vigentes: la baja, el apartado, la venta y el cierre ya las retiran. */
const active = (businessId: string) => ({ businessId, opportunity: {
  businessId, status: "Seguimiento pendiente", product: { businessId, status: "AVAILABLE", reservation: null },
} }) satisfies Prisma.FollowUpWhereInput;

/** Seguimientos vencidos o para el día indicado (AAAA-MM-DD de Hermosillo). */
export function countDueFollowUps(tx: Prisma.TransactionClient, businessId: string, today: string) {
  return tx.followUp.count({ where: { ...active(businessId), dueOn: { lte: today } } });
}

export function countFollowUps(tx: Prisma.TransactionClient, businessId: string) {
  return tx.followUp.count({ where: active(businessId) });
}

/** Los más urgentes primero, con lo mínimo para el Resumen. */
export function nextFollowUps(tx: Prisma.TransactionClient, businessId: string, take: number) {
  return tx.followUp.findMany({ where: active(businessId), orderBy: [{ dueOn: "asc" }, { opportunityId: "asc" }], take,
    select: { opportunityId: true, dueOn: true, opportunity: { select: { nextAction: true,
      customer: { select: { name: true } }, product: { select: { name: true } } } } } });
}
