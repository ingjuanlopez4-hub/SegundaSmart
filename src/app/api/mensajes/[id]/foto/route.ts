import { z } from "zod";
import { photoRetryInput } from "@/lib/messaging/input";
import { recoverPhoto } from "@/lib/messaging/photo";
import { configuredPhotoDownload } from "@/lib/messaging/whatsapp";
import { requireApiUser } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin" };
  const user = await requireApiUser();
  if (!user) return new Response(null, { status: 401, headers });
  const { id } = await params;
  const photo = await db.messagePhoto.findFirst({
    where: { messageId: id, available: true, message: { businessId: user.businessId, direction: "entrante" } },
    select: { jpeg: true },
  });
  if (!photo?.jpeg) return new Response(null, { status: 404, headers });
  return new Response(new Uint8Array(photo.jpeg), { headers: { ...headers, "Content-Type": "image/jpeg" } });
}

export const maxDuration = 30;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireApiUser();
  if (!user) return new Response(null, { status: 401 });
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return new Response(null, { status: 415 });
  const input = photoRetryInput.safeParse(await request.json().catch(() => null));
  const { id } = await params;
  if (!input.success || !z.string().cuid().safeParse(id).success) return new Response(null, { status: 422 });
  const { businessId, failures } = input.data;
  const download = configuredPhotoDownload();
  if (businessId !== user.businessId || !download) return new Response(null, { status: 403 });

  // La reserva exige el contador visto en pantalla. Un doble toque tardío no gasta otro intento.
  const result = await recoverPhoto(businessId, id, "whatsapp", download, { failures });
  if (result === "quota") return new Response(null, { status: 507 });
  const photo = await db.messagePhoto.findFirst({
    where: { messageId: id, message: { businessId, direction: "entrante", conversation: { channel: { provider: "whatsapp" } } } },
    select: { available: true, pending: { select: { failures: true } } },
  });
  if (!photo) return new Response(null, { status: 404 });
  return Response.json({ available: photo.available, failures: photo.pending?.failures ?? null },
    { headers: { "Cache-Control": "private, no-store" } });
}
