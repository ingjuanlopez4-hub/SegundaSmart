import type { Prisma } from "@prisma/client";

export function stopProductFollowUps(tx: Prisma.TransactionClient, businessId: string, productId: string) {
  return tx.opportunity.updateMany({
    where: { businessId, productId, status: "Seguimiento pendiente" },
    data: { status: "Contactada", nextAction: null },
  });
}
