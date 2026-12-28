import { requireApiUser } from "@/lib/auth";
import { apiError, handleApiError } from "@/lib/http";
import { MessagingConflict } from "@/lib/messaging";
import { draftReply } from "@/lib/messaging/draft";
import { messageReader } from "@/lib/messaging/reader";
import { draftInput } from "@/lib/messaging/input";
import { absoluteAppUrl } from "@/lib/product-reference";

// El proveedor de IA tiene 8 segundos para responder.
export const maxDuration = 20;

export async function POST(request: Request) {
  const user = await requireApiUser();
  if (!user) return apiError("Inicia sesión para continuar", 401);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return apiError("Se requiere JSON", 415);
  const input = draftInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return apiError("Solicitud inválida.", 422);
  const { businessId, conversationId } = input.data;
  if (user.businessId !== businessId) return apiError("Vuelve al negocio de la conversación.", 403);
  try {
    return Response.json(await draftReply(businessId, conversationId, path => absoluteAppUrl(path, request.url), await messageReader(businessId)),
      { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof MessagingConflict) return apiError(error.message, 409);
    return handleApiError(error);
  }
}
