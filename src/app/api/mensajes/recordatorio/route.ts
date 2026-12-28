import type { z } from "zod";
import { requireApiUser } from "@/lib/auth";
import { apiError, handleApiError } from "@/lib/http";
import { MessagingConflict } from "@/lib/messaging";
import { cancelInput, remindersInput } from "@/lib/messaging/input";
import { cancelReminder, runnerSecret, setReminders } from "@/lib/messaging/reminders";

type User = NonNullable<Awaited<ReturnType<typeof requireApiUser>>>;
async function handle<T extends { businessId: string }>(request: Request, schema: z.ZodType<T>, act: (user: User, input: T) => Promise<unknown>) {
  const user = await requireApiUser();
  if (!user) return apiError("Inicia sesión para continuar", 401);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return apiError("Se requiere JSON", 415);
  const input = schema.safeParse(await request.json().catch(() => null));
  if (!input.success) return apiError("Solicitud inválida.", 422);
  if (input.data.businessId !== user.businessId) return apiError("Cambiaste de negocio. Actualiza la página.", 403);
  try {
    await act(user, input.data);
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof MessagingConflict) return apiError(error.message, 409);
    return handleApiError(error);
  }
}

/** Activar requiere quien ejecute la cola. Apagar siempre se puede y retira lo programado. */
export const PATCH = (request: Request) => handle(request, remindersInput, async (user, { reminders, schedule }) => {
  if (reminders && !runnerSecret()) throw new MessagingConflict("Los recordatorios no están configurados en este servidor.");
  await setReminders(user, reminders, schedule);
});

export const DELETE = (request: Request) => handle(request, cancelInput, (user, { id }) => cancelReminder(user.businessId, id));
