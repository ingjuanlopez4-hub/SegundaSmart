import { Prisma } from "@prisma/client";
import { requireApiUser } from "@/lib/auth";
import { baleAction, collected, pieceCost } from "@/lib/bales";
import { db } from "@/lib/db";
import { apiError, handleApiError } from "@/lib/http";

export async function POST(request: Request) {
  const user = await requireApiUser();
  if (!user) return apiError("Inicia sesión para continuar", 401);
  const { businessId } = user;
  try {
    const input = baleAction.parse(await request.json());
    if (input.action === "create") {
      const { name, investment, quantity } = input;
      const lot = await db.bale.create({ data: { businessId, name, investment, quantity } });
      return Response.json({ id: lot.id }, { status: 201 });
    }
    return await db.$transaction(async tx => {
      if (input.action === "assign") {
        const { baleId, productId } = input;
        const lot = await tx.bale.findFirst({
          where: { id: baleId, businessId },
          include: { _count: { select: { items: true } } },
        });
        if (!lot || lot._count.items >= lot.quantity || pieceCost(lot, lot._count.items) !== input.cost)
          return apiError("La paca cambió o ya está completa. Actualiza la página.", 409);
        const updated = await tx.product.updateMany({
          where: { id: productId, businessId, status: "AVAILABLE", reservation: null, baleItem: null },
          data: { costCents: input.cost, costPending: false },
        });
        if (!updated.count) return apiError("La pieza no está disponible para esta paca.", 409);
        await tx.baleItem.create({ data: { productId, baleId, position: lot._count.items } });
        return Response.json({ id: productId }, { status: 201 });
      }
      const { productId, id, amount, kind, balance } = input;
      const item = await tx.baleItem.findFirst({
        where: { productId, bale: { businessId }, product: { businessId } },
        include: { movements: true, product: { include: { entries: true, sale: true } } },
      });
      const sale = item?.product.sale;
      if (!item || !sale || sale.businessId !== businessId) return apiError("Venta no disponible", 404);
      const current = collected(item);
      const amountCents = kind === "refund" ? -amount : amount;
      if (current !== balance) return apiError("El saldo cambió. Actualiza la página.", 409);
      if (current + amountCents < 0 || current + amountCents > sale.amountCents)
        return apiError("Revisa el importe y el saldo disponible.", 422);
      await tx.baleMovement.create({ data: { id, productId, amountCents } });
      return Response.json({ id }, { status: 201 });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
      return apiError("Nombre de paca o movimiento ya registrado.", 409);
    if (error instanceof SyntaxError) return apiError("Solicitud inválida", 400);
    return handleApiError(error);
  }
}
