import { requireApiUser } from "@/lib/auth";
import { apiError, handleApiError } from "@/lib/http";
import { MessagingConflict, sendReply } from "@/lib/messaging";
import { replyInput } from "@/lib/messaging/input";

// El proveedor tiene 15 segundos para responder.
export const maxDuration = 30;

export async function POST(request: Request) {
  const user = await requireApiUser();
  if (!user) return apiError("Inicia sesión para continuar", 401);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return apiError("Se requiere JSON", 415);
  const input = replyInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return apiError("Revisa el mensaje.", 422);
  const { businessId, ...reply } = input.data;
  if (user.businessId !== businessId) return apiError("Vuelve al negocio de la conversación.", 403);
  try {
    const { status, reason } = await sendReply(user, reply);
    return Response.json({ status, reason }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof MessagingConflict) return apiError(error.message, 409);
    return handleApiError(error);
  }
}
