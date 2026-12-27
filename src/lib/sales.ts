import { stopFollowUps } from "./follow-ups";
import { saleReceiptId } from "./sale-receipt";
import { Prisma, PrismaClient } from "@prisma/client";

type TransactionClient = Prisma.TransactionClient;

export class ProductAlreadySoldError extends Error {}

export async function registerSale(
  prisma: PrismaClient,
  input: { businessId: string; productId: string; amountCents: number; method?: string | null; operationId?: string },
) {
  // La clave primaria conserva el comprobante aunque se pierda la respuesta HTTP.
  const id = input.operationId
    ? await saleReceiptId(input.businessId, input.operationId)
    : undefined;
  return prisma.$transaction(async (tx) => {
    if (id) {
      const prior = await tx.sale.findUnique({ where: { id } });
      if (prior) {
        if (prior.businessId !== input.businessId || prior.productId !== input.productId || prior.amountCents !== input.amountCents
          || prior.method !== (input.method ?? null))
          throw new ProductAlreadySoldError("La operación ya se registró con otros datos");
        return prior;
      }
    }
    return sellAvailable(tx, input, id);
  });
}

export async function sellAvailable(
  tx: TransactionClient,
  input: { businessId: string; productId: string; amountCents: number; method?: string | null },
  id?: string,
) {
  const claimed = await tx.product.updateMany({
    where: {
      id: input.productId,
      businessId: input.businessId,
      status: "AVAILABLE",
      reservation: null,
    },
    data: { status: "SOLD" },
  });
  if (claimed.count !== 1)
    throw new ProductAlreadySoldError("El producto ya fue vendido o no existe");
  await stopFollowUps(tx, input.businessId, { productId: input.productId });
  return tx.sale.create({
    data: {
      id,
      businessId: input.businessId,
      productId: input.productId,
      amountCents: input.amountCents,
      method: input.method ?? null,
    },
  });
}
