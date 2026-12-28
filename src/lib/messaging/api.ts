import type { z } from "zod";
import { requireApiUser } from "../auth";
import { apiError, handleApiError } from "../http";
import { MessagingConflict } from ".";

type User = NonNullable<Awaited<ReturnType<typeof requireApiUser>>>;

/** Sesión, formato, validación y negocio activo antes de ejecutar la acción. */
export async function handle<T extends { businessId: string }>(request: Request, schema: z.ZodType<T, z.ZodTypeDef, unknown>, action: (input: T, user: User) => Promise<unknown>) {
  const user = await requireApiUser();
  if (!user) return apiError("Inicia sesión para continuar", 401);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return apiError("Se requiere JSON", 415);
  const input = schema.safeParse(await request.json().catch(() => null));
  if (!input.success) return apiError(input.error.issues[0]?.path.length ? input.error.issues[0].message : "Revisa los datos.", 422);
  if (user.businessId !== input.data.businessId) return apiError("Cambiaste de negocio. Actualiza la página.", 403);
  try {
    await action(input.data, user);
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof MessagingConflict) return apiError(error.message, 409);
    return handleApiError(error);
  }
}
