import { stopProductFollowUps } from "@/lib/follow-ups";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError, handleApiError } from "@/lib/http";
import {
  operationSchema,
  calculateReservation,
  ReservationConflict,
} from "@/lib/reservation";
import { sellAvailable, ProductAlreadySoldError } from "@/lib/sales";

const schema = z
  .object({ productId: z.string().cuid(), operation: operationSchema })
  .strict();
export async function POST(request: Request) {
  try {
    const user = await requireApiUser();
    if (!user) return apiError("Inicia sesión para continuar", 401);
    const { businessId } = user;
    const { productId, operation: op } = schema.parse(await request.json());
    const result = await db.$transaction(async (tx) => {
      // Adquirir el bloqueo de escritura antes de calcular el saldo en SQLite.
      const where = { id: productId, businessId, status: "AVAILABLE" as const };
      const claim = await tx.product.updateMany({
        where,
        data: { updatedAt: new Date() },
      });
      if (!claim.count)
        throw new ReservationConflict("La pieza ya no está disponible.");
      const product = await tx.product.findFirstOrThrow({
        where,
        select: { priceCents: true, reservation: true },
      });
      const { next, settled, amountCents, method } = calculateReservation(
        product.priceCents,
        product.reservation,
        op,
      );
      await tx.reservationEntry.create({
        data: { id: op.id, productId, action: op.action, amountCents, method },
      });
      if (next)
        await tx.reservation.upsert({
          where: { productId },
          create: { productId, ...next },
          update: next,
        });
      else await tx.reservation.delete({ where: { productId } });
      if (op.action === "open" || op.action === "cancel")
        await stopProductFollowUps(tx, businessId, productId);
      if (settled)
        await sellAvailable(tx, {
          productId,
          businessId,
          amountCents: product.priceCents,
        });
      return { settled };
    });
    return Response.json(result);
  } catch (error) {
    if (
      error instanceof ReservationConflict ||
      error instanceof ProductAlreadySoldError
    )
      return apiError(error.message, 409);
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    )
      return apiError(
        "Movimiento ya registrado. Actualiza el inventario.",
        409,
      );
    if (error instanceof SyntaxError)
      return apiError("Solicitud inválida.", 400);
    return handleApiError(error);
  }
}
