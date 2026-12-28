import { requireApiUser } from "@/lib/auth";
import { profileInput } from "@/lib/business-profile";
import { db } from "@/lib/db";
import { apiError, handleApiError } from "@/lib/http";

/** Datos públicos de la tienda activa. Guardar de nuevo reemplaza los anteriores. */
export async function PUT(request: Request) {
  const user = await requireApiUser();
  if (!user) return apiError("Inicia sesión para continuar", 401);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return apiError("Se requiere JSON", 415);
  try {
    const { businessId, ...input } = profileInput.parse(await request.json());
    if (businessId !== user.businessId) return apiError("Cambiaste de negocio. Actualiza la página.", 403);
    const data = Object.fromEntries(Object.entries(input).map(([key, value]) => [key, value || null]));
    await db.businessProfile.upsert({ where: { businessId }, create: { businessId, ...data }, update: data });
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof SyntaxError) return apiError("Solicitud inválida", 400);
    return handleApiError(error);
  }
}
