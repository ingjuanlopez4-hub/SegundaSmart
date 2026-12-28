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
