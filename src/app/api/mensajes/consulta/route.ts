import { requireApiUser } from "@/lib/auth";
import { apiError, handleApiError } from "@/lib/http";
import { MessagingConflict } from "@/lib/messaging";
import { inquiryInput } from "@/lib/messaging/input";
import { linkInquiry } from "@/lib/messaging/inquiry";

export async function POST(request: Request) {
  const user = await requireApiUser();
  if (!user) return apiError("Inicia sesión para continuar", 401);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return apiError("Se requiere JSON", 415);
  const input = inquiryInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return apiError("Elige una pieza.", 422);
  const { businessId, conversationId, productId } = input.data;
  if (user.businessId !== businessId) return apiError("Vuelve al negocio de la conversación.", 403);
  try {
    return Response.json({ id: await linkInquiry(user, conversationId, productId) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof MessagingConflict) return apiError(error.message, 409);
    return handleApiError(error);
  }
}
