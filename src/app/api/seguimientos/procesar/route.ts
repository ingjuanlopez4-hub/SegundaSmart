import { dispatchScheduled, schedulerReady, validScheduler } from "@/lib/messaging/scheduled";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const headers = { "Cache-Control": "no-store" };

/** Lo llama un programador externo cada pocos minutos con «Authorization: Bearer CRON_SECRET». */
export async function GET(request: Request) {
  // Reservar el tiempo de un envío completo antes del límite de la función.
  const startBefore = performance.now() + 40_000;
  if (!schedulerReady()) return Response.json({ error: "No configurado" }, { status: 503, headers });
  if (!validScheduler(request.headers.get("authorization"))) return Response.json({ error: "No autorizado" }, { status: 401, headers });
  return Response.json(await dispatchScheduled({ startBefore }), { headers });
}
export const POST = GET;
