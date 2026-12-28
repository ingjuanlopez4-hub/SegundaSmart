import { requireApiUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError, handleApiError } from "@/lib/http";
import { assistantInput } from "@/lib/messaging/input";
import { aiReady } from "@/lib/messaging/reader";

/** Activar requiere proveedor configurado. Desactivar siempre se puede. */
export async function PATCH(request: Request) {
  const user = await requireApiUser();
  if (!user) return apiError("Inicia sesión para continuar", 401);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return apiError("Se requiere JSON", 415);
  const input = assistantInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return apiError("Solicitud inválida.", 422);
  const { businessId, readsMessages } = input.data;
  if (businessId !== user.businessId) return apiError("Cambiaste de negocio. Actualiza la página.", 403);
  if (readsMessages && !aiReady()) return apiError("La IA no está configurada en este servidor.", 409);
  try {
    await db.assistantSettings.upsert({ where: { businessId }, create: { businessId, readsMessages }, update: { readsMessages } });
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}
