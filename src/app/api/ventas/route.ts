import { requireApiUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError, handleApiError } from "@/lib/http";
import { ProductAlreadySoldError, registerSale } from "@/lib/sales";
import { saleSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const user = await requireApiUser();
  if (!user) return apiError("Inicia sesión para continuar", 401);
  try {
    const input = saleSchema.parse(await request.json());
    if (input.sync && (input.sync.businessId !== user.businessId || input.sync.userId !== user.id))
      return apiError("Vuelve a la cuenta y al negocio de la venta", 403);
    const sale = await registerSale(db, { businessId: user.businessId, productId: input.productId, amountCents: input.amount, method: input.method, operationId: input.sync?.operationId });
    return Response.json({ id: sale.id }, { status: 201 });
  } catch (error) {
    if (error instanceof ProductAlreadySoldError) return apiError(error.message, 409);
    return handleApiError(error);
  }
}
