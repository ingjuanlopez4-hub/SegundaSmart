import { z } from "zod";
import { requireApiUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError, handleApiError } from "@/lib/http";
import { removeProductPhoto, storeProductPhoto } from "@/lib/photo-storage";
import { readPhotoUpload } from "@/lib/product-photo";
import { productSchema, productVersion } from "@/lib/validation";

export const runtime = "nodejs";

const productId = z.string().cuid();
async function discard(remove: (() => Promise<void>) | null) {
  try { await remove?.(); } catch { /* La foto huérfana no impide responder. */ }
}

const editConflict = "La pieza cambió, se vendió o se apartó mientras la editabas. Recarga para ver sus datos actuales.";

/**
 * Edita una pieza disponible y sin apartar del negocio de la sesión.
 * La escritura es condicional a la versión vista (updatedAt): si otra
 * operación la modificó, se vendió o se apartó, responde 409 sin cambios.
 */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireApiUser();
  if (!user) return apiError("Inicia sesión para continuar", 401);
  const parsedId = productId.safeParse((await params).id);
  if (!parsedId.success) return apiError("Pieza no encontrada", 404);
  const id = parsedId.data;
  let removeNewPhoto: (() => Promise<void>) | null = null;
  try {
    const form = await request.formData().catch(() => null);
    if (!form) return apiError("Solicitud inválida", 400);
    const version = productVersion.parse(form.get("version"));
    const input = productSchema.parse({
      name: form.get("name"), category: form.get("category"), condition: form.get("condition"), defects: form.get("defects"),
      description: form.get("description"), cost: form.get("cost"), costPending: form.get("costPending"), price: form.get("price"), suggestedPrice: form.get("suggestedPrice") ?? "",
    });
    const photo = form.get("photo");
    // Un campo de archivo sin selección llega como File vacío y sin nombre: conserva la foto actual.
    const replacing = photo instanceof File && (photo.size > 0 || photo.name !== "");
    const upload = replacing ? await readPhotoUpload(photo) : null;
    if (typeof upload === "string") return apiError(upload, 422);

    const current = await db.product.findFirst({
      where: { id, businessId: user.businessId },
      select: { photoPath: true, baleItem: { select: { productId: true } } },
    });
    if (!current) return apiError("Pieza no encontrada", 404);

    const stored = upload ? await storeProductPhoto(user.businessId, upload.bytes, upload.extension) : null;
    removeNewPhoto = stored?.remove ?? null;
    const result = await db.product.updateMany({
      where: { id, businessId: user.businessId, status: "AVAILABLE", reservation: null, updatedAt: new Date(version) },
      data: {
        name: input.name, category: input.category, condition: input.condition, defects: input.defects ?? null,
        description: input.description, priceCents: input.price,
        suggestedCents: typeof input.suggestedPrice === "number" ? input.suggestedPrice : null,
        // En piezas de paca el costo lo asigna la paca y no se edita aquí.
        ...(current.baleItem ? {} : { costCents: input.cost, costPending: input.costPending }),
        ...(stored ? { photoPath: stored.url } : {}),
      },
    });
    if (!result.count) {
      await discard(removeNewPhoto);
      removeNewPhoto = null;
      return apiError(editConflict, 409);
    }
    removeNewPhoto = null;
    if (stored) await removeProductPhoto(user.businessId, current.photoPath).catch((error: unknown) => {
      console.error("No se pudo borrar la fotografía reemplazada", error);
    });
    return Response.json({ id });
  } catch (error) {
    await discard(removeNewPhoto);
    return handleApiError(error);
  }
}
