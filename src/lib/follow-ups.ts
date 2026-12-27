import type { Prisma } from "@prisma/client";

export async function stopFollowUps(tx: Prisma.TransactionClient, businessId: string,
  scope: { productId: string } | { customerId: string }) {
  await tx.followUp.deleteMany({ where: { businessId, opportunity: scope } });
  return tx.opportunity.updateMany({
    where: { businessId, ...scope, status: "Seguimiento pendiente" },
    data: { status: "Contactada", nextAction: null },
  });
}

export function stopProductFollowUps(tx: Prisma.TransactionClient, businessId: string, productId: string) {
  return stopFollowUps(tx, businessId, { productId });
}
