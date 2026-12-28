import { createHash, timingSafeEqual } from "node:crypto";
import { apiError, handleApiError } from "@/lib/http";
import { dropOldReferences } from "@/lib/messaging/photo";
import { runReminders, runnerSecret } from "@/lib/messaging/reminders";
import { absoluteAppUrl } from "@/lib/product-reference";

export const maxDuration = 60;
const digest = (value: string) => createHash("sha256").update(value).digest();

/** La llama un programador externo con GET y su secreto. Sin secreto configurado no existe. */
export async function GET(request: Request) {
  const secret = runnerSecret();
  if (!secret) return apiError("No disponible", 404);
  if (!timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest("Bearer " + secret))) return apiError("No autorizado", 401);
  try {
    await dropOldReferences();
    return Response.json(await runReminders(path => absoluteAppUrl(path, request.url)), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}
