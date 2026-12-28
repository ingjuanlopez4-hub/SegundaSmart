import { requireApiUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError, handleApiError } from "@/lib/http";
import { pesosToCents } from "@/lib/money";
import { reportPeriod } from "@/lib/monthly-report";
import { costInput } from "@/lib/service-cost";

/** Costos del servicio en un mes. Guardar de nuevo reemplaza los de ese mes. */
export async function PUT(request: Request) {
  const user = await requireApiUser();
  if (!user) return apiError("Inicia sesión para continuar", 401);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return apiError("Se requiere JSON", 415);
  try {
    const { businessId, month, monthly, ai, messaging, infrastructure } = costInput.parse(await request.json().catch(() => null));
    if (businessId !== user.businessId) return apiError("Cambiaste de negocio. Actualiza la página.", 403);
    // reportPeriod regresa al mes actual ante uno futuro o anterior al inicio.
    if (reportPeriod(month).month !== month) return apiError("Elige un mes que ya empezó.", 422);
    const data = { monthlyCents: pesosToCents(monthly), aiCents: pesosToCents(ai), messagingCents: pesosToCents(messaging), infrastructureCents: pesosToCents(infrastructure), owner: user.name };
    await db.serviceCost.upsert({ where: { businessId_month: { businessId, month } }, create: { businessId, month, ...data }, update: data });
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}
