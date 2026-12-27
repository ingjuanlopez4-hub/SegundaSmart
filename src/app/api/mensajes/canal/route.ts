import type { z } from "zod";
import { requireApiUser } from "@/lib/auth";
import { apiError, handleApiError } from "@/lib/http";
import { MessagingConflict } from "@/lib/messaging";
import { linkWhatsApp, setSending, unlinkWhatsApp } from "@/lib/messaging/channel";
import { channelInput, sendingInput, unlinkInput } from "@/lib/messaging/input";

async function handle<T extends { businessId: string }>(request: Request, schema: z.ZodType<T>, action: (input: T) => Promise<void>) {
  const user = await requireApiUser();
  if (!user) return apiError("Inicia sesión para continuar", 401);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return apiError("Se requiere JSON", 415);
  const input = schema.safeParse(await request.json().catch(() => null));
  if (!input.success) return apiError(input.error.issues[0]?.path.length ? input.error.issues[0].message : "Revisa los datos.", 422);
  if (user.businessId !== input.data.businessId) return apiError("Cambiaste de negocio. Actualiza la página.", 403);
  try {
    await action(input.data);
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof MessagingConflict) return apiError(error.message, 409);
    return handleApiError(error);
  }
}

export const POST = (request: Request) => handle(request, channelInput, input => linkWhatsApp(input.businessId, input));
export const PATCH = (request: Request) => handle(request, sendingInput, input => setSending(input.businessId, input.externalId, input.sendingEnabled));
export const DELETE = (request: Request) => handle(request, unlinkInput, input => unlinkWhatsApp(input.businessId, input.externalId));
