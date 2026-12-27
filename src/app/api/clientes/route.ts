import { Prisma } from "@prisma/client";
import { requireApiUser } from "@/lib/auth";
import { apiError } from "@/lib/http";
import { crmInput } from "@/lib/crm-input";
import { CrmConflict, listOpportunities, recordContact } from "@/lib/crm";

export async function POST(request: Request) {
  const user = await requireApiUser();
  if (!user) return apiError("Inicia sesión para continuar", 401);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return apiError("Se requiere JSON", 415);
  const input = crmInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return apiError("Revisa los datos de la consulta.", 422);
  if (user.businessId !== input.data.businessId) return apiError("Vuelve al negocio de la consulta.", 403);
  try {
    const id = await recordContact(user, input.data);
    if (input.data.action === "link") return Response.json({ id });
    const scope = input.data.action === "consent" ? { customerId: id } :
      input.data.action === "linkReservation" ? { sameProductAs: id } : { id };
    const rows = await listOpportunities(user.businessId, scope);
    return Response.json({ id, rows }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof CrmConflict) return apiError(error.message, 409);
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
      return apiError("Ya existe el registro. Actualiza la página.", 409);
    return apiError("No pudimos guardar. Intenta de nuevo.", 500);
  }
}
