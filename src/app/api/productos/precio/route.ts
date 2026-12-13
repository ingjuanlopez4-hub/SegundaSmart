import { requireApiUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError, handleApiError } from "@/lib/http";
import { priceChange } from "@/lib/validation";

export async function PATCH(request: Request) {
  const user = await requireApiUser();
  if (!user) return apiError("Inicia sesión para continuar", 401);
  try {
    const { productId, previous, price, cost } = priceChange.parse(await request.json());
    const result = await db.product.updateMany({
      where: {
        id: productId, businessId: user.businessId, status: "AVAILABLE",
        reservation: null, priceCents: previous, costCents: cost,
      },
      data: { priceCents: price },
    });
    if (!result.count) return apiError("La pieza cambió o ya no está disponible. Actualiza el inventario para revisarla.", 409);
    return Response.json({ priceCents: price });
  } catch (error) {
    if (error instanceof SyntaxError) return apiError("Solicitud inválida", 400);
    return handleApiError(error);
  }
}
