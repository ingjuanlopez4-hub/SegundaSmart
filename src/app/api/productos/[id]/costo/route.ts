import { z } from "zod";
import { requireApiUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError, handleApiError } from "@/lib/http";
import { costCompletion } from "@/lib/validation";

const productId = z.string().cuid();

/**
 * Completa el costo de una pieza registrada sin él. Sirve también para piezas
 * vendidas o apartadas, que no se pueden editar: así su ganancia deja de estar
 * incompleta. Solo actúa si el costo sigue pendiente (no sobrescribe un costo).
 */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireApiUser();
  if (!user) return apiError("Inicia sesión para continuar", 401);
  const parsedId = productId.safeParse((await params).id);
  if (!parsedId.success) return apiError("Pieza no encontrada", 404);
  try {
    const { cost } = costCompletion.parse(await request.json());
    const result = await db.product.updateMany({
      where: { id: parsedId.data, businessId: user.businessId, costPending: true, baleItem: null },
      data: { costCents: cost, costPending: false },
    });
    if (!result.count) {
      const exists = await db.product.count({ where: { id: parsedId.data, businessId: user.businessId } });
      return exists ? apiError("El costo de esta pieza ya está registrado. Actualiza la página.", 409) : apiError("Pieza no encontrada", 404);
    }
    return Response.json({ id: parsedId.data, costCents: cost });
  } catch (error) {
    if (error instanceof SyntaxError) return apiError("Solicitud inválida", 400);
    return handleApiError(error);
  }
}
