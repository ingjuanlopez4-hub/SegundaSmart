import { Prisma } from "@prisma/client";
import { z } from "zod";
import { pieceCost } from "@/lib/bales";
import { requireApiUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError, handleApiError } from "@/lib/http";
import { storeProductPhoto } from "@/lib/photo-storage";
import { generateProductReference } from "@/lib/product-reference";
import { productSchema } from "@/lib/validation";
import { readPhotoUpload } from "@/lib/product-photo";

class BaleConflict extends Error {}

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await requireApiUser();
  if (!user) return apiError("Inicia sesión para continuar", 401);
  let removeSavedPhoto: (() => Promise<void>) | null = null;
  try {
    const form = await request.formData();
    const photo = form.get("photo");
    if (!(photo instanceof File)) return apiError("Agrega una fotografía", 422);
    const upload = await readPhotoUpload(photo);
    if (typeof upload === "string") return apiError(upload, 422);
    const baleId = z.string().cuid("Paca inválida").optional().parse(form.get("baleId") || undefined);
    const input = productSchema.parse({
      name: form.get("name"), category: form.get("category"), condition: form.get("condition"), defects: form.get("defects"),
      description: form.get("description"), cost: form.get("cost"), costPending: form.get("costPending"), price: form.get("price"), suggestedPrice: form.get("suggestedPrice") ?? "",
    });
    const photoStorage = await storeProductPhoto(user.businessId, upload.bytes, upload.extension);
    removeSavedPhoto = photoStorage.remove;
    let product: Awaited<ReturnType<typeof db.product.create>> | null = null;
    for (let attempt = 0; attempt < 5 && !product; attempt += 1) {
      try {
        const data = {
          businessId: user.businessId, reference: generateProductReference(), name: input.name,
          category: input.category, condition: input.condition, defects: input.defects,
          description: input.description, costCents: input.cost, costPending: input.costPending, priceCents: input.price,
          suggestedCents: typeof input.suggestedPrice === "number" ? input.suggestedPrice : null,
          photoPath: photoStorage.url,
        };
        product = baleId ? await db.$transaction(async tx => {
          const lot = await tx.bale.findFirst({
            where: { id: baleId, businessId: user.businessId },
            include: { _count: { select: { items: true } } },
          });
          if (!lot || lot._count.items >= lot.quantity)
            throw new BaleConflict("Paca completa o no disponible. Elige otra paca.");
          const position = lot._count.items;
          return tx.product.create({ data: {
            ...data, costCents: pieceCost(lot, position), costPending: false,
            baleItem: { create: { baleId, position } },
          } });
        }) : await db.product.create({ data });
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002" || attempt === 4) throw error;
      }
    }
    if (!product) throw new Error("No se pudo generar una referencia única");
    return Response.json({ id: product.id }, { status: 201 });
  } catch (error) {
    if (removeSavedPhoto) await removeSavedPhoto().catch(() => undefined);
    if (error instanceof BaleConflict) return apiError(error.message, 409);
    return handleApiError(error);
  }
}
