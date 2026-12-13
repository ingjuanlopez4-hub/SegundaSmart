import { Prisma } from "@prisma/client";
import { requireApiUser } from "@/lib/auth";
import { baleAction, collected } from "@/lib/bales";
import { db } from "@/lib/db";
import { apiError, handleApiError } from "@/lib/http";

export async function POST(request: Request) {
  const user = await requireApiUser();
  if (!user) return apiError("Inicia sesión para continuar", 401);
  try {
    const input = baleAction.parse(await request.json());
    if (input.action !== "movement") return apiError("Movimiento inválido.", 422);
    const { id, productId, amount, balance, kind, method } = input;
    if (!method) return apiError("Elige el medio de pago: efectivo o transferencia", 422);
    const { businessId } = user;
    return await db.$transaction(async tx => {
      const sale = await tx.sale.findFirst({
        where: { businessId, productId, product: { businessId, baleItem: null } },
        select: {
          id: true, amountCents: true,
          movements: { select: { amountCents: true } },
          product: { select: { entries: { select: { amountCents: true } } } },
        },
      });
      if (!sale) return apiError("Venta no disponible.", 404);
      const current = collected(sale);
      if (current !== balance) return apiError("El saldo cambió. Actualiza el historial.", 409);
      const amountCents = kind === "refund" ? -amount : amount;
      if (current + amountCents < 0 || current + amountCents > sale.amountCents)
        return apiError("Revisa el importe y el saldo disponible.", 422);
      await tx.saleMovement.create({ data: { id, saleId: sale.id, amountCents, method } });
      return Response.json({ id }, { status: 201 });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
      return apiError("Movimiento ya registrado. Actualiza el historial.", 409);
    if (error instanceof SyntaxError) return apiError("Solicitud inválida.", 400);
    return handleApiError(error);
  }
}
