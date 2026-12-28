import { createHash, timingSafeEqual } from "node:crypto";
import { photoTimeoutMs } from "@/lib/messaging/whatsapp-photo";
import { processEvents } from "@/lib/messaging/events";
import { parseWhatsApp, validSignature, configuredPhotoDownload } from "@/lib/messaging/whatsapp";

export const runtime = "nodejs";
export const maxDuration = 60;
// Meta documenta hasta 3 MB por evento.
const maxBytes = 3 * 1024 * 1024;
const reply = (status: number, body = "") => new Response(body, { status, headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });
const digest = (value: string) => createHash("sha256").update(value).digest();

export function GET(request: Request) {
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (!token) return reply(503);
  const query = new URL(request.url).searchParams;
  const challenge = query.get("hub.challenge");
  if (query.get("hub.mode") !== "subscribe" || !challenge || !timingSafeEqual(digest(query.get("hub.verify_token") ?? ""), digest(token)))
    return reply(403);
  return reply(200, challenge);
}

async function readBody(request: Request) {
  if (Number(request.headers.get("content-length")) > maxBytes) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (request.body) for await (const chunk of request.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength;
    if (size > maxBytes) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function POST(request: Request) {
  // Reservar un intento completo y 5 s para conversión, persistencia y respuesta.
  const startBefore = performance.now() + maxDuration * 1000 - photoTimeoutMs - 5_000;
  const secret = process.env.WHATSAPP_APP_SECRET;
  // Sin configurar no se acepta nada. Meta reintenta mientras no reciba 200.
  if (!secret) return reply(503);
  const signature = request.headers.get("x-hub-signature-256");
  if (!signature) return reply(401);
  const body = await readBody(request);
  if (!body) return reply(413);
  if (!validSignature(body, signature, secret)) return reply(401);
  let payload: unknown;
  try {
    payload = JSON.parse(body.toString("utf8"));
  } catch {
    return reply(400);
  }
  try {
    const download = configuredPhotoDownload();
    const { unknown, skipped } = await processEvents("whatsapp", parseWhatsApp(payload), download, startBefore);
    // Solo recuentos: los mensajes y teléfonos no van a los registros.
    if (unknown || skipped) console.warn("Webhook de WhatsApp con elementos sin guardar", { unknown, skipped });
    return reply(200);
  } catch (error) {
    console.error("No se guardó un evento de WhatsApp", error instanceof Error ? error.name : "Error");
    return reply(500);
  }
}
