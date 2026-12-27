import type { Prisma } from "@prisma/client";

/** Retira los pendientes y sus fechas dentro de la transacción que los vuelve incompatibles. */
export async function stopFollowUps(tx: Prisma.TransactionClient, businessId: string,
  scope: { productId: string } | { customerId: string }) {
  await tx.followUp.deleteMany({ where: { businessId, opportunity: { businessId, ...scope } } });
  await tx.opportunity.updateMany({
    where: { ...scope, businessId, status: "Seguimiento pendiente" },
    data: { status: "Contactada", nextAction: null },
  });
}

/** Seguimientos vencidos o para el día indicado (AAAA-MM-DD de Hermosillo). */
export function countDueFollowUps(tx: Prisma.TransactionClient, businessId: string, today: string) {
  return tx.followUp.count({ where: { businessId, dueOn: { lte: today }, opportunity: {
    status: "Seguimiento pendiente", product: { businessId, status: "AVAILABLE", reservation: null },
  } } });
}
